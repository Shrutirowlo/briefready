"""
Feature 5: Scope Creep Radar.

Compares a new client / developer request against the *approved* scope (latest approved agreement
snapshot, falling back to the latest pending snapshot and then the live brief), classifies it as
IN_SCOPE / OUT_OF_SCOPE / AMBIGUOUS with evidence quoted from that scope, and manages the resulting
change request through a recorded workflow (freelancer review -> client decision -> new agreement version).

Design rules:
- Evidence only ever quotes text that exists in the reference scope; nothing is invented.
- Uncertain requests are AMBIGUOUS (with clarification questions), never silently OUT_OF_SCOPE.
- Effort is only estimated when the request matches a known work category; otherwise the freelancer is
  asked for an estimate instead of the system fabricating one.
- Every state change is appended to `scope_change_events` with the revision number.
"""
from __future__ import annotations

import hashlib
import math
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Iterable, Literal, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import BriefReadyError, ConflictError, GeminiAPIError, GeminiUnavailableError
from ..models import (
    AcceptanceTestRecord,
    ApprovedBriefVersionRecord,
    BriefRecord,
    ChangeRequestRecord,
    FreelancerProfileRecord,
    GitHubConnectionRecord,
    GitHubRepositoryMappingRecord,
    GitHubWebhookEventRecord,
    JiraConnectionRecord,
    JiraProjectMappingRecord,
    JiraWebhookEventRecord,
    RequirementRecord,
    ScenarioRecord,
    ScopeChangeEventRecord,
)
from ..schemas import (
    AnalyzeChangeRequestInput,
    ChangeRequestActionInput,
    ChangeRequestEventSchema,
    ChangeRequestSchema,
    ClarificationQuestionSchema,
    ClientChangeRequestItemSchema,
    DecideChangeRequestInput,
    ScopeEvidenceItemSchema,
    ScopeIntegrationScanResponse,
    ScopeIntegrationStatusSchema,
    ScopeRadarSummarySchema,
    ScopeReferenceSchema,
)
from .agreement_service import AgreementService
from .gemini_service import GeminiService

FINAL_STATUSES = {"approved", "rejected", "withdrawn"}
OPEN_STATUSES = {"proposed", "needs_clarification", "clarification_requested", "awaiting_client"}
BR_CODE_RE = re.compile(r"\bBR-\d{3,}\b", re.IGNORECASE)

_STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "these", "those", "want", "wants", "need", "needs",
    "also", "website", "site", "app", "application", "system", "feature", "features", "please", "should",
    "would", "could", "can", "will", "able", "have", "has", "had", "into", "onto", "our", "your", "their",
    "them", "they", "there", "here", "some", "any", "all", "more", "add", "adding", "added", "new", "make",
    "like", "just", "only", "too", "very", "page", "pages", "screen", "user", "users", "customer",
    "customers", "client", "clients", "via", "using", "use", "allow", "allows", "let", "lets", "get",
    "when", "then", "given", "who", "what", "which", "where", "how", "are", "was", "were", "been", "being",
    "its", "it's", "not", "but", "out", "scope", "phase", "v1", "support", "supports", "option", "options",
    # vague words that carry no scope meaning on their own
    "better", "best", "good", "great", "nice", "nicer", "improve", "improved", "improvement", "fix", "fixes",
    "stuff", "thing", "things", "something", "hmm", "okay", "change", "changes", "update", "updates", "tweak",
    "tweaks", "small", "quick", "simple", "asap", "request", "requests", "item", "items",
}
# Words that signal the client is asking for something extra.
_ADDITIVE_SIGNALS = re.compile(
    r"\b(add|adding|another|extra|additional|new|also|integrate|integration|plus|as well|on top)\b", re.I
)

# Known work categories -> (keywords, min hours, max hours, dependency hints). Only used when matched.
_ESTIMATE_CATEGORIES: list[tuple[str, tuple[str, ...], float, float, list[str]]] = [
    ("realtime", ("live chat", "chat", "websocket", "real-time", "realtime", "video call", "messaging"), 16, 28,
     ["Real-time messaging backend", "Notification & moderation controls"]),
    ("payments", ("payment", "subscription", "wallet", "refund", "stripe", "razorpay", "upi", "invoice", "billing"),
     12, 20, ["Payment provider webhooks", "Failure / refund state handling"]),
    ("integration", ("erp", "quickbooks", "salesforce", "hubspot", "zapier", "api sync", "sync", "crm", "webhook"),
     14, 26, ["Third-party API credentials and sandbox", "Error handling & retries"]),
    ("location", ("gps", "map", "maps", "geolocation", "live tracking", "fleet"), 14, 24,
     ["Maps / location provider", "Background location permissions"]),
    ("reporting", ("analytics", "dashboard", "report", "reports", "export", "csv", "chart"), 8, 16,
     ["Reporting queries", "Role permission checks"]),
    ("auth", ("login", "sign in", "signup", "sso", "otp", "2fa", "oauth", "google login", "password"), 6, 12,
     ["Identity provider configuration", "Session / security review"]),
    ("notifications", ("email", "sms", "whatsapp", "push notification", "notification", "reminder"), 6, 12,
     ["Messaging provider account", "Template & opt-out handling"]),
    ("localization", ("language", "translation", "multilingual", "hindi", "marathi", "localization"), 8, 16,
     ["Translation content", "Locale QA"]),
    ("mobile", ("android", "ios", "mobile app", "play store", "app store"), 40, 80,
     ["App store accounts", "Device QA matrix"]),
    ("search", ("search", "filter", "filters", "sort"), 6, 12, ["Indexing / query tuning"]),
    ("ui", ("design", "theme", "dark mode", "layout", "animation", "redesign", "branding", "logo"), 4, 10,
     ["Design review", "Visual regression QA"]),
    ("content", ("blog", "cms", "faq", "content", "upload", "gallery", "image"), 6, 12, ["Content model & admin UI"]),
]

_RECOMMENDED_ACTION = {
    "in_scope": "proceed_in_scope",
    "needs_clarification": "ask_client_clarification",
    "clarification_requested": "answer_client_clarification",
    "proposed": "send_change_request",
    "proposed_no_estimate": "add_estimate_then_send",
    "awaiting_client": "await_client_decision",
    "approved": "plan_approved_change",
    "rejected": "no_action",
    "withdrawn": "no_action",
}


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _stem(word: str) -> str:
    for suffix in ("ings", "ing", "ies", "ers", "ed", "es", "er", "s"):
        if len(word) > len(suffix) + 3 and word.endswith(suffix):
            return word[: -len(suffix)] + ("y" if suffix == "ies" else "")
    return word


def tokenize(text: str) -> set[str]:
    return {
        _stem(w)
        for w in re.findall(r"[a-z0-9][a-z0-9\-]{2,}", (text or "").lower())
        if w not in _STOPWORDS and not w.isdigit()
    }


def _clip(text: Optional[str], limit: int = 280) -> Optional[str]:
    if not text:
        return None
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _dedupe_key_for_text(title: str, text: str) -> str:
    norm = " ".join(sorted(tokenize(f"{title} {text}"))) or " ".join(f"{title} {text}".lower().split())
    return "text:" + hashlib.sha256(norm.encode("utf-8")).hexdigest()[:40]


@dataclass
class ScopeItem:
    kind: str
    reference: Optional[str]
    title: str
    quote: Optional[str]
    tokens: set[str]
    positive: bool  # does matching this item mean "covered by scope"?


@dataclass
class ScopeReference:
    basis: Literal["approved_agreement", "pending_agreement", "current_brief"]
    version_number: Optional[int]
    version_status: Optional[str]
    approved_at: Optional[str]
    snapshot: dict
    items: list[ScopeItem] = field(default_factory=list)

    @property
    def requirement_codes(self) -> list[str]:
        return [i.reference for i in self.items if i.kind == "requirement" and i.reference]

    def to_schema(self) -> ScopeReferenceSchema:
        return ScopeReferenceSchema(
            basis=self.basis,
            version_number=self.version_number,
            version_status=self.version_status,
            approved_at=self.approved_at,
            confirmed_requirement_count=sum(1 for i in self.items if i.kind == "requirement"),
            acceptance_criteria_count=sum(1 for i in self.items if i.kind == "acceptance_criterion"),
            out_of_scope_count=sum(1 for i in self.items if i.kind == "out_of_scope"),
            approved_change_count=sum(1 for i in self.items if i.kind == "approved_change"),
            budget_range=self.snapshot.get("budgetRange"),
            target_deadline=self.snapshot.get("targetDeadline"),
            requirement_codes=self.requirement_codes,
        )


@dataclass
class Classification:
    classification: Literal["IN_SCOPE", "OUT_OF_SCOPE", "AMBIGUOUS"]
    confidence: Literal["high", "medium", "low"]
    explanation: str
    related_codes: list[str]
    evidence: list[dict]
    questions: list[dict]
    matched_code: Optional[str]
    estimate_category: Optional[str] = None
    estimate_hours: float = 0.0
    dependencies: list[str] = field(default_factory=list)
    analysis_mode: str = "rules"


def _final_brief_list(fb: dict, *keys: str) -> list[str]:
    for k in keys:
        v = fb.get(k)
        if isinstance(v, list):
            return [str(x) for x in v if str(x).strip()]
    return []


class ScopeCreepService:
    # ------------------------------------------------------------------ reference scope

    @staticmethod
    def resolve_reference(db: Session, brief: BriefRecord) -> ScopeReference:
        versions = list(
            db.scalars(
                select(ApprovedBriefVersionRecord)
                .where(ApprovedBriefVersionRecord.brief_id == brief.id)
                .order_by(ApprovedBriefVersionRecord.version_number.desc())
            ).all()
        )
        approved = next((v for v in versions if v.status == "approved"), None)
        pending = next((v for v in versions if v.status == "pending_signatures"), None)
        if approved is not None:
            ref = ScopeReference(
                basis="approved_agreement",
                version_number=approved.version_number,
                version_status=approved.status,
                approved_at=approved.client_approved_at or approved.freelancer_approved_at,
                snapshot=dict(approved.canonical_snapshot_json or {}),
            )
        elif pending is not None:
            ref = ScopeReference(
                basis="pending_agreement",
                version_number=pending.version_number,
                version_status=pending.status,
                approved_at=None,
                snapshot=dict(pending.canonical_snapshot_json or {}),
            )
        else:
            ref = ScopeReference(
                basis="current_brief",
                version_number=None,
                version_status=None,
                approved_at=None,
                snapshot=AgreementService.build_canonical_snapshot(brief, brief.current_agreement_version or 0),
            )
        ref.items = ScopeCreepService._collect_items(db, brief, ref.snapshot)
        return ref

    @staticmethod
    def _collect_items(db: Session, brief: BriefRecord, snap: dict) -> list[ScopeItem]:
        items: list[ScopeItem] = []
        for r in snap.get("confirmedRequirements") or []:
            text = " ".join(str(r.get(k) or "") for k in ("title", "explanation", "sourceEvidence"))
            items.append(
                ScopeItem("requirement", r.get("code"), str(r.get("title") or ""),
                          _clip(r.get("sourceEvidence") or r.get("explanation")), tokenize(text), True)
            )
        for r in snap.get("unresolvedItemsSeparate") or []:
            text = " ".join(str(r.get(k) or "") for k in ("title", "explanation", "sourceEvidence"))
            items.append(
                ScopeItem("unresolved_requirement", r.get("code"), str(r.get("title") or ""),
                          _clip(r.get("sourceEvidence") or r.get("explanation")), tokenize(text), False)
            )
        confirmed_codes = {i.reference for i in items if i.kind == "requirement"}
        for t in db.scalars(select(AcceptanceTestRecord).where(AcceptanceTestRecord.brief_id == brief.id)).all():
            if confirmed_codes and t.requirement_code not in confirmed_codes:
                continue
            clause = f"Given {t.given_clause}, when {t.when_clause}, then {t.then_clause}"
            items.append(
                ScopeItem("acceptance_criterion", t.requirement_code, t.requirement_title, _clip(clause),
                          tokenize(f"{t.requirement_title} {t.when_clause} {t.then_clause}"), True)
            )
        fb = snap.get("finalBrief") or {}
        for d in _final_brief_list(fb, "deliverables"):
            items.append(ScopeItem("deliverable", None, _clip(d, 160) or d, _clip(d), tokenize(d), True))
        for a in _final_brief_list(fb, "acceptanceCriteria", "acceptance_criteria"):
            items.append(ScopeItem("acceptance_criterion", None, _clip(a, 160) or a, _clip(a), tokenize(a), True))
        for o in _final_brief_list(fb, "outOfScope", "out_of_scope", "rejectedFeatures", "rejected_features"):
            items.append(ScopeItem("out_of_scope", None, _clip(o, 160) or o, _clip(o), tokenize(o), False))
        for c in _final_brief_list(fb, "assumptionsAndLimitations", "assumptions_and_limitations"):
            items.append(ScopeItem("constraint", None, _clip(c, 160) or c, _clip(c), tokenize(c), False))
        for cr in db.scalars(
            select(ChangeRequestRecord).where(
                ChangeRequestRecord.brief_id == brief.id, ChangeRequestRecord.status == "approved"
            )
        ).all():
            items.append(
                ScopeItem("approved_change", cr.id, cr.title, _clip(cr.request_text),
                          tokenize(f"{cr.title} {cr.request_text}"), True)
            )
        return items

    # ------------------------------------------------------------------ classification

    @staticmethod
    def _estimate(text: str) -> tuple[Optional[str], float, list[str], tuple[int, int]]:
        lower = f" {text.lower()} "
        for name, keywords, lo, hi, deps in _ESTIMATE_CATEGORIES:
            if any(re.search(rf"(?<![a-z]){re.escape(k)}(?![a-z])", lower) for k in keywords):
                return name, round((lo + hi) / 2.0, 1), deps, (int(lo), int(hi))
        return None, 0.0, [], (0, 0)

    @staticmethod
    def classify(ref: ScopeReference, title: str, text: str) -> Classification:
        full = f"{title} {text}"
        req_tokens = tokenize(text) | tokenize(title if title.lower() != "new client request" else "")
        scored = []
        for item in ref.items:
            overlap = req_tokens & item.tokens
            if overlap:
                scored.append((len(overlap), item, sorted(overlap)))
        scored.sort(key=lambda s: (-s[0], 0 if s[1].kind == "requirement" else 1))
        positives = [s for s in scored if s[1].positive]
        exclusions = [s for s in scored if s[1].kind == "out_of_scope"]
        unresolved = [s for s in scored if s[1].kind == "unresolved_requirement"]
        has_scope = any(i.kind in {"requirement", "deliverable", "approved_change"} for i in ref.items)
        n_req = max(1, len(req_tokens))

        def ev(entries: Iterable[tuple[int, ScopeItem, list[str]]], limit: int = 4) -> list[dict]:
            out = []
            for _n, item, terms in list(entries)[:limit]:
                out.append({"kind": item.kind, "reference": item.reference, "title": item.title,
                            "quote": item.quote, "overlap_terms": terms[:8]})
            return out

        def codes(entries: Iterable[tuple[int, ScopeItem, list[str]]]) -> list[str]:
            seen: list[str] = []
            for _n, item, _t in entries:
                if item.reference and BR_CODE_RE.fullmatch(item.reference) and item.reference not in seen:
                    seen.append(item.reference)
            return seen[:5]

        explicit_codes = [c.upper() for c in BR_CODE_RE.findall(full)]
        known_codes = set(ref.requirement_codes)
        cat, hours, deps, _rng = ScopeCreepService._estimate(full)

        if len(req_tokens) < 2:
            return Classification(
                "AMBIGUOUS", "low",
                "The request is too short to compare against the approved scope. Ask the client for more detail.",
                [], [{"kind": "no_match", "reference": None, "title": "Not enough detail to compare", "quote": None,
                      "overlap_terms": []}],
                [{"code": "describe_expected_behaviour", "text": "Could you describe what should happen, who uses it and where it appears?", "params": {}}],
                None,
            )

        if not has_scope:
            return Classification(
                "AMBIGUOUS", "low",
                "There is no confirmed scope to compare against yet, so this request cannot be classified with confidence.",
                [], [{"kind": "no_match", "reference": None, "title": "No confirmed requirements in the reference scope",
                      "quote": None, "overlap_terms": []}],
                [{"code": "no_approved_scope", "text": "Should this be included in the first agreed version of the scope?", "params": {}}],
                None, cat, 0.0, deps,
            )

        best_pos = positives[0] if positives else None
        if best_pos and best_pos[0] == 1 and 1 / n_req < 0.34:
            best_pos = None  # a single shared generic word (e.g. "buyer") is not a real relation
        best_exc = exclusions[0] if exclusions else None

        # 1) Request names something the agreement explicitly excludes.
        if best_exc and best_exc[0] >= 2 and best_exc[0] / n_req >= 0.3 and (not best_pos or best_exc[0] >= best_pos[0]):
            return Classification(
                "OUT_OF_SCOPE", "high",
                f"The approved scope explicitly lists this as out of scope: “{best_exc[1].title}”.",
                codes(positives), ev([best_exc] + positives[:2]), [], None, cat, hours, deps,
            )

        # 2) Request touches an item the client never confirmed.
        if unresolved and unresolved[0][0] >= 2 and (not best_pos or unresolved[0][0] >= best_pos[0]):
            item = unresolved[0][1]
            return Classification(
                "AMBIGUOUS", "medium",
                f"This relates to {item.reference or 'an item'} (“{item.title}”), which was never confirmed in the approved scope.",
                [item.reference] if item.reference else [], ev(unresolved[:2] + positives[:2]),
                [{"code": "confirm_unresolved_item", "params": {"code": item.reference or "", "title": item.title},
                  "text": f"Is {item.reference or 'this item'} (“{item.title}”) part of the agreed scope or a new addition?"}],
                item.reference,
            )

        if best_pos:
            overlap_n, item, _terms = best_pos
            covered = set().union(*(s[1].tokens for s in positives[:3]))
            uncovered = sorted(req_tokens - covered)
            ratio = overlap_n / n_req
            strong = overlap_n >= 3 or (overlap_n >= 2 and ratio >= 0.5)
            additive = bool(_ADDITIVE_SIGNALS.search(full))
            related = codes(positives)
            if explicit_codes:
                related = [c for c in explicit_codes if c in known_codes] + [c for c in related if c not in explicit_codes]
            label = item.reference or item.title
            if strong and (len(uncovered) <= 2 or (not additive and len(uncovered) <= 3)):
                return Classification(
                    "IN_SCOPE", "high" if ratio >= 0.6 else "medium",
                    f"Covered by the approved scope: {label} (“{item.title}”).",
                    related[:5], ev(positives), [], related[0] if related else None,
                )
            question = {
                "code": "confirm_part_of_requirement",
                "params": {"code": item.reference or "", "title": item.title, "terms": ", ".join(uncovered[:5])},
                "text": (
                    f"Is “{', '.join(uncovered[:5]) or 'this'}” part of {label} (“{item.title}”) "
                    "as already agreed, or an addition to it?"
                ),
            }
            return Classification(
                "AMBIGUOUS", "medium" if strong else "low",
                (
                    f"Partly matches {label} (“{item.title}”), but it also asks for "
                    f"{', '.join(uncovered[:5]) or 'details'} that the approved scope does not mention."
                ),
                related[:5], ev(positives), [question], related[0] if related else None, cat, 0.0, deps,
            )

        # 3) Nothing in the approved scope relates to the request.
        return Classification(
            "OUT_OF_SCOPE", "medium",
            "Nothing in the approved scope (requirements, acceptance criteria, deliverables or approved changes) covers this request.",
            [], [{"kind": "no_match", "reference": None, "title": "No related item in the approved scope", "quote": None,
                  "overlap_terms": []}],
            [], None, cat, hours, deps,
        )

    # ------------------------------------------------------------------ serialisation

    @staticmethod
    def _estimate_meta(rec: ChangeRequestRecord) -> tuple[bool, Optional[str], Optional[int], Optional[int]]:
        basis = rec.estimate_basis or ""
        if rec.estimate_basis is None and rec.reference_basis is None:
            # Legacy rows (created before the radar rework) always carried a numeric estimate.
            available = rec.estimated_additional_hours > 0
            category = None
        else:
            available = bool(basis) and rec.estimated_additional_hours > 0
            category = basis.split(":", 1)[1] if basis.startswith("rules:") else (basis or None)
        if not available:
            return False, category, None, None
        hrs = rec.estimated_additional_hours
        return True, category, max(1, math.ceil(hrs / 8.0)), max(1, math.ceil(hrs / 5.0))

    @staticmethod
    def _recommended(rec: ChangeRequestRecord, estimate_available: bool) -> str:
        if rec.status == "proposed" and not estimate_available:
            return _RECOMMENDED_ACTION["proposed_no_estimate"]
        return _RECOMMENDED_ACTION.get(rec.status, "review")

    @staticmethod
    def to_schema(rec: ChangeRequestRecord, *, include_events: bool = True) -> ChangeRequestSchema:
        available, category, dmin, dmax = ScopeCreepService._estimate_meta(rec)
        status_val = rec.status if rec.status in OPEN_STATUSES | FINAL_STATUSES | {"in_scope"} else "proposed"
        evidence = [ScopeEvidenceItemSchema(**e) for e in (rec.evidence_json or []) if isinstance(e, dict)]
        if not evidence and rec.agreement_evidence:
            evidence = [ScopeEvidenceItemSchema(kind="requirement" if rec.matched_requirement_code else "no_match",
                                                reference=rec.matched_requirement_code,
                                                title=rec.agreement_evidence[:160], quote=rec.agreement_evidence)]
        related = list(rec.related_requirement_codes_json or [])
        if not related and rec.matched_requirement_code:
            related = [rec.matched_requirement_code]
        return ChangeRequestSchema(
            id=rec.id,
            brief_id=rec.brief_id,
            title=rec.title,
            request_text=rec.request_text,
            classification=rec.classification if rec.classification in {"IN_SCOPE", "OUT_OF_SCOPE", "AMBIGUOUS"} else "AMBIGUOUS",  # type: ignore[arg-type]
            matched_requirement_id=rec.matched_requirement_id,
            matched_requirement_code=rec.matched_requirement_code,
            related_requirement_codes=related,
            agreement_evidence=rec.agreement_evidence,
            evidence=evidence,
            explanation=rec.explanation,
            analysis_mode="gemini" if (rec.estimate_basis or "").startswith("gemini") or "gemini" in (rec.reference_basis or "") else ("rules" if rec.reference_basis else "legacy"),
            confidence=rec.confidence if rec.confidence in {"high", "medium", "low"} else "medium",  # type: ignore[arg-type]
            estimate_available=available,
            estimate_category=category,
            estimated_additional_hours=rec.estimated_additional_hours if available else 0.0,
            estimated_additional_cost=rec.estimated_additional_cost if available else 0.0,
            estimated_days_min=dmin,
            estimated_days_max=dmax,
            currency_code=rec.currency_code,
            deadline_impact=rec.deadline_impact,
            dependencies=list(rec.dependencies_json or []),
            risks=list(rec.risks_json or []),
            assumptions=list(rec.assumptions_json or []),
            clarification_questions=[
                ClarificationQuestionSchema(code=q.get("code", "custom"), text=q.get("text", ""),
                                            params={k: str(v) for k, v in (q.get("params") or {}).items()})
                for q in (rec.clarification_questions_json or []) if isinstance(q, dict)
            ],
            status=status_val,  # type: ignore[arg-type]
            recommended_action=ScopeCreepService._recommended(rec, available),
            freelancer_decision=rec.freelancer_decision,
            client_decision=rec.client_decision,
            freelancer_response=rec.freelancer_response,
            client_response=rec.client_response,
            resulting_version_number=rec.resulting_version_number,
            reference_basis=(rec.reference_basis or "").replace("+gemini", "") or None,
            reference_version_number=rec.reference_version_number,
            source=rec.source or "manual",
            source_ref=rec.source_ref,
            revision=rec.revision or 1,
            events=[
                ChangeRequestEventSchema(
                    id=e.id, revision=e.revision, event_type=e.event_type, actor_role=e.actor_role,
                    actor_name=e.actor_name, from_status=e.from_status, to_status=e.to_status, note=e.note,
                    created_at=e.created_at,
                )
                for e in sorted(rec.events, key=lambda e: e.created_at)
            ] if include_events else [],
            created_at=rec.created_at,
            updated_at=rec.updated_at,
        )

    @staticmethod
    def to_client_schema(rec: ChangeRequestRecord) -> ClientChangeRequestItemSchema:
        full = ScopeCreepService.to_schema(rec, include_events=False)
        return ClientChangeRequestItemSchema(
            id=full.id, title=full.title, request_text=full.request_text, classification=full.classification,
            explanation=full.explanation, related_requirement_codes=full.related_requirement_codes,
            clarification_questions=full.clarification_questions, estimate_available=full.estimate_available,
            estimated_additional_hours=full.estimated_additional_hours,
            estimated_additional_cost=full.estimated_additional_cost, estimated_days_min=full.estimated_days_min,
            estimated_days_max=full.estimated_days_max, currency_code=full.currency_code, status=full.status,
            freelancer_response=full.freelancer_response, client_response=full.client_response,
            revision=full.revision, updated_at=full.updated_at,
        )

    # ------------------------------------------------------------------ queries

    @staticmethod
    def list_requests(db: Session, brief_id: str) -> list[ChangeRequestSchema]:
        rows = db.scalars(
            select(ChangeRequestRecord)
            .where(ChangeRequestRecord.brief_id == brief_id)
            .order_by(ChangeRequestRecord.created_at.desc())
        ).all()
        return [ScopeCreepService.to_schema(r) for r in rows]

    @staticmethod
    def list_for_client(db: Session, brief_id: str) -> list[ClientChangeRequestItemSchema]:
        rows = db.scalars(
            select(ChangeRequestRecord)
            .where(
                ChangeRequestRecord.brief_id == brief_id,
                ChangeRequestRecord.status.in_(["awaiting_client", "clarification_requested", "approved", "rejected"]),
            )
            .order_by(ChangeRequestRecord.updated_at.desc())
        ).all()
        # Only items that were actually shared with the client (or decided by them) are visible.
        return [
            ScopeCreepService.to_client_schema(r)
            for r in rows
            if r.freelancer_decision == "sent" or r.client_decision != "pending"
        ]

    @staticmethod
    def _rate(db: Session, freelancer_id: str) -> tuple[float, str]:
        profile = db.scalars(
            select(FreelancerProfileRecord).where(FreelancerProfileRecord.freelancer_id == freelancer_id)
        ).first()
        rate = float(profile.hourly_rate) if profile and profile.hourly_rate else 1000.0
        currency = (profile.currency_code if profile and profile.currency_code else "INR").upper()
        return rate, currency

    @staticmethod
    def summary(db: Session, brief: BriefRecord) -> ScopeRadarSummarySchema:
        ref = ScopeCreepService.resolve_reference(db, brief)
        rate, currency = ScopeCreepService._rate(db, brief.freelancer_id or "")
        rows = [r for r in db.scalars(select(ChangeRequestRecord).where(ChangeRequestRecord.brief_id == brief.id)).all()
                if r.status != "withdrawn"]
        s = ScopeRadarSummarySchema(reference=ref.to_schema(), currency_code=currency, hourly_rate=rate,
                                    integrations=ScopeCreepService._integration_status(db, brief))
        s.total = len(rows)
        for r in rows:
            available, *_ = ScopeCreepService._estimate_meta(r)
            if r.classification == "IN_SCOPE":
                s.in_scope += 1
            elif r.classification == "OUT_OF_SCOPE":
                s.out_of_scope += 1
            else:
                s.ambiguous += 1
            if r.status in {"proposed", "needs_clarification", "clarification_requested"}:
                s.pending_change_requests += 1
            if r.status == "awaiting_client":
                s.awaiting_client += 1
            if r.status in OPEN_STATUSES and available:
                s.pending_hours += r.estimated_additional_hours
                s.pending_cost += r.estimated_additional_cost
            if r.status == "approved":
                s.approved += 1
                if available:
                    s.approved_hours += r.estimated_additional_hours
                    s.approved_cost += r.estimated_additional_cost
            if r.status == "rejected":
                s.rejected += 1
        s.pending_hours, s.pending_cost = round(s.pending_hours, 1), round(s.pending_cost, 2)
        s.approved_hours, s.approved_cost = round(s.approved_hours, 1), round(s.approved_cost, 2)
        return s

    @staticmethod
    def _integration_status(db: Session, brief: BriefRecord) -> ScopeIntegrationStatusSchema:
        repo = db.scalars(select(GitHubRepositoryMappingRecord).where(GitHubRepositoryMappingRecord.brief_id == brief.id)).first()
        jira = db.scalars(select(JiraProjectMappingRecord).where(JiraProjectMappingRecord.brief_id == brief.id)).first()
        gh_events = db.scalars(select(GitHubWebhookEventRecord).where(
            GitHubWebhookEventRecord.brief_id == brief.id, GitHubWebhookEventRecord.flagged_out_of_scope.is_(True))).all()
        jr_events = db.scalars(select(JiraWebhookEventRecord).where(
            JiraWebhookEventRecord.brief_id == brief.id, JiraWebhookEventRecord.flagged_out_of_scope.is_(True))).all()
        existing = {k for k in db.scalars(select(ChangeRequestRecord.dedupe_key).where(
            ChangeRequestRecord.brief_id == brief.id, ChangeRequestRecord.dedupe_key.is_not(None))).all()}
        unanalysed = sum(1 for e in gh_events if (k := ScopeCreepService._github_key(e)) and k not in existing)
        unanalysed += sum(1 for e in jr_events if e.issue_key and f"jira:{e.issue_key}" not in existing)
        return ScopeIntegrationStatusSchema(
            github_repo=getattr(repo, "full_name", None) if repo else None,
            github_unlinked_events=len(gh_events),
            jira_project=jira.project_key if jira else None,
            jira_unlinked_events=len(jr_events),
            unanalysed_items=unanalysed,
        )

    # ------------------------------------------------------------------ creation

    @staticmethod
    def _find_duplicate(db: Session, brief_id: str, key: str) -> Optional[ChangeRequestRecord]:
        return db.scalars(
            select(ChangeRequestRecord).where(
                ChangeRequestRecord.brief_id == brief_id,
                ChangeRequestRecord.dedupe_key == key,
                ChangeRequestRecord.status.not_in(["withdrawn"]),
            )
        ).first()

    @staticmethod
    def _add_event(db: Session, rec: ChangeRequestRecord, event_type: str, actor_role: str, *,
                   actor_name: Optional[str] = None, from_status: Optional[str] = None,
                   to_status: Optional[str] = None, note: Optional[str] = None) -> None:
        evt = ScopeChangeEventRecord(
            id=_uid("sce"), change_request_id=rec.id, brief_id=rec.brief_id, revision=rec.revision or 1,
            event_type=event_type, actor_role=actor_role, actor_name=(actor_name or None) and actor_name[:190],
            from_status=from_status, to_status=to_status, note=(note or None) and note[:4000],
            snapshot_json={
                "classification": rec.classification, "status": rec.status,
                "estimatedAdditionalHours": rec.estimated_additional_hours,
                "estimatedAdditionalCost": rec.estimated_additional_cost, "currencyCode": rec.currency_code,
                "deadlineImpact": rec.deadline_impact,
            },
            created_at=_now_iso(),
        )
        db.add(evt)
        rec.events.append(evt)

    @staticmethod
    def _create(
        db: Session, *, brief: BriefRecord, freelancer_id: str, title: str, text: str, source: str,
        source_ref: Optional[str], dedupe_key: str, mode: str = "demo", hourly_rate: Optional[float] = None,
        currency_code: Optional[str] = None, actor_role: str = "freelancer", actor_name: Optional[str] = None,
    ) -> ChangeRequestRecord:
        ref = ScopeCreepService.resolve_reference(db, brief)
        result = ScopeCreepService.classify(ref, title, text)
        result = ScopeCreepService._maybe_refine_with_gemini(brief, ref, title, text, result, mode)
        rate, currency = ScopeCreepService._rate(db, freelancer_id)
        rate = float(hourly_rate or rate)
        currency = (currency_code or currency).upper()

        has_estimate = result.classification == "OUT_OF_SCOPE" and result.estimate_hours > 0
        hours = result.estimate_hours if has_estimate else 0.0
        if result.classification == "OUT_OF_SCOPE":
            status = "proposed"
        elif result.classification == "AMBIGUOUS":
            status = "needs_clarification"
        else:
            status = "in_scope"
        if has_estimate:
            dmin, dmax = max(1, math.ceil(hours / 8.0)), max(1, math.ceil(hours / 5.0))
            deadline = f"+{dmin}-{dmax} working days (estimate)"
        elif result.classification == "IN_SCOPE":
            deadline = "No change to the agreed timeline"
        elif result.classification == "AMBIGUOUS":
            deadline = "Unknown until clarified"
        else:
            deadline = "Needs an estimate from the freelancer"
        target_deadline = ref.snapshot.get("targetDeadline")
        assumptions = []
        if has_estimate:
            assumptions.append(
                f"Rule-based estimate for '{result.estimate_category}' work: {hours:g} h at {currency} {rate:,.0f}/h. "
                "Review before sending to the client."
                if result.analysis_mode == "rules"
                else f"AI-assisted estimate: {hours:g} h at {currency} {rate:,.0f}/h. Review before sending."
            )
        if target_deadline and result.classification != "IN_SCOPE":
            assumptions.append(f"Agreed target deadline: {target_deadline}.")
        if ref.basis != "approved_agreement":
            assumptions.append(
                "Compared against the pending agreement snapshot (not yet signed by both parties)."
                if ref.basis == "pending_agreement"
                else "Compared against the current brief because no agreement version exists yet."
            )

        matched_req = None
        if result.matched_code:
            matched_req = next((r for r in brief.requirements if (r.requirement_code or "").upper() == result.matched_code.upper()), None)
        now = _now_iso()
        evidence_text = next((e.get("quote") or e.get("title") for e in result.evidence if e.get("kind") != "no_match"), None)
        rec = ChangeRequestRecord(
            id=_uid("chg"), brief_id=brief.id, freelancer_id=freelancer_id, title=title.strip()[:240],
            request_text=text.strip(), classification=result.classification,
            matched_requirement_id=matched_req.id if matched_req else None,
            matched_requirement_code=result.matched_code,
            agreement_evidence=evidence_text or "Not covered by the approved scope.",
            explanation=result.explanation, confidence=result.confidence,
            estimated_additional_hours=hours, estimated_additional_cost=round(hours * rate, 2),
            currency_code=currency, deadline_impact=deadline[:190],
            dependencies_json=result.dependencies[:6] if result.classification != "IN_SCOPE" else [],
            risks_json=(["Starting work before the client approves this change risks unpaid effort."]
                        if result.classification == "OUT_OF_SCOPE" else []),
            assumptions_json=assumptions, status=status, freelancer_decision="pending", client_decision="pending",
            resulting_version_number=None, created_at=now, updated_at=now, source=source, source_ref=source_ref,
            dedupe_key=dedupe_key, related_requirement_codes_json=result.related_codes,
            evidence_json=result.evidence, clarification_questions_json=result.questions,
            reference_version_number=ref.version_number,
            reference_basis=ref.basis + ("+gemini" if result.analysis_mode == "gemini" else ""),
            estimate_basis=(f"{'gemini' if result.analysis_mode == 'gemini' else 'rules'}:{result.estimate_category or 'general'}"
                            if has_estimate else ""),
            revision=1,
        )
        db.add(rec)
        ScopeCreepService._add_event(db, rec, "created", actor_role, actor_name=actor_name, to_status=status,
                                     note=f"Source: {source}" + (f" ({source_ref})" if source_ref else ""))
        return rec

    @staticmethod
    def _maybe_refine_with_gemini(brief: BriefRecord, ref: ScopeReference, title: str, text: str,
                                  result: Classification, mode: str) -> Classification:
        if mode not in {"auto", "gemini"}:
            return result
        gemini = GeminiService()
        if not gemini.configured and mode != "gemini":
            return result
        try:
            ctx = "\n".join(
                f"- [{i.kind}] {i.reference or ''} {i.title} ({i.quote or ''})" for i in ref.items[:80]
            )
            out = gemini.analyze_scope_creep(project_name=brief.name, approved_requirements_context=ctx,
                                             new_request_text=f"{title}: {text}")
        except (GeminiUnavailableError, GeminiAPIError):
            if mode == "gemini":
                raise
            return result
        known = set(ref.requirement_codes)
        code = (out.matched_requirement_code or "").upper() or None
        if code and code not in known:
            code = None  # never accept an invented requirement code
        classification = out.classification
        if classification == "OUT_OF_SCOPE" and result.classification == "IN_SCOPE" and result.confidence == "high":
            classification = "AMBIGUOUS"  # disagreement between evidence and model -> ask, don't decide
        related = ([code] if code else []) + [c for c in result.related_codes if c != code]
        cat = result.estimate_category
        hours = result.estimate_hours
        if classification == "OUT_OF_SCOPE" and out.estimated_additional_hours > 0:
            hours = round(float(out.estimated_additional_hours), 1)
            cat = cat or "general"
        questions = result.questions
        if classification == "AMBIGUOUS" and not questions:
            questions = [{"code": "describe_expected_behaviour", "params": {},
                          "text": "Could you describe what should happen, who uses it and where it appears?"}]
        return Classification(
            classification, out.confidence, out.explanation[:2000], related[:5], result.evidence, questions,
            code, cat, hours, (out.dependencies or result.dependencies)[:6], "gemini",
        )

    @staticmethod
    def analyze_request(db: Session, *, brief: BriefRecord, freelancer_id: str,
                        payload: AnalyzeChangeRequestInput) -> ChangeRequestSchema:
        key = (f"{payload.source}:{payload.source_ref.strip().lower()}" if payload.source_ref
               else _dedupe_key_for_text(payload.title, payload.request_text))
        dup = ScopeCreepService._find_duplicate(db, brief.id, key)
        if dup is not None:
            raise ConflictError(
                f"This request was already analysed as change request {dup.id} ('{dup.title}').",
                code="change_request_duplicate",
            )
        rec = ScopeCreepService._create(
            db, brief=brief, freelancer_id=freelancer_id, title=payload.title, text=payload.request_text,
            source=payload.source, source_ref=payload.source_ref, dedupe_key=key, mode=payload.mode,
            hourly_rate=payload.hourly_rate, currency_code=payload.currency_code,
        )
        db.commit()
        db.refresh(rec)
        return ScopeCreepService.to_schema(rec)

    @staticmethod
    def analyze_work_item(db: Session, *, brief: BriefRecord, title: str, text: str, source: str,
                          source_ref: str, dedupe_key: str) -> Optional[ChangeRequestRecord]:
        """Rule-based analysis for integration events (GitHub/Jira). Returns None for duplicates. No commit."""
        if ScopeCreepService._find_duplicate(db, brief.id, dedupe_key) is not None:
            return None
        return ScopeCreepService._create(
            db, brief=brief, freelancer_id=brief.freelancer_id or "", title=title, text=text or title,
            source=source, source_ref=source_ref, dedupe_key=dedupe_key, mode="demo", actor_role="system",
            actor_name=source.capitalize(),
        )

    @staticmethod
    def submit_from_client(db: Session, *, brief: BriefRecord, title: str, text: str,
                           client_name: Optional[str]) -> ClientChangeRequestItemSchema:
        key = _dedupe_key_for_text(title, text)
        dup = ScopeCreepService._find_duplicate(db, brief.id, key)
        if dup is not None:
            raise ConflictError("You already submitted this request.", code="change_request_duplicate")
        rec = ScopeCreepService._create(
            db, brief=brief, freelancer_id=brief.freelancer_id or "", title=title, text=text,
            source="client_portal", source_ref=None, dedupe_key=key, mode="demo", actor_role="client",
            actor_name=client_name,
        )
        db.commit()
        db.refresh(rec)
        return ScopeCreepService.to_client_schema(rec)

    @staticmethod
    def scan_integrations(db: Session, *, brief: BriefRecord) -> ScopeIntegrationScanResponse:
        created: list[ChangeRequestRecord] = []
        skipped = scanned = 0
        for e in db.scalars(select(GitHubWebhookEventRecord).where(
                GitHubWebhookEventRecord.brief_id == brief.id,
                GitHubWebhookEventRecord.flagged_out_of_scope.is_(True))).all():
            key = ScopeCreepService._github_key(e)
            if not key:
                continue
            scanned += 1
            title = re.sub(r"^(PR|Issue) #\d+:\s*", "", e.payload_summary).strip() or e.payload_summary
            rec = ScopeCreepService.analyze_work_item(db, brief=brief, title=f"GitHub: {title}"[:240],
                                                      text=title, source="github", source_ref=key.split(":", 1)[1],
                                                      dedupe_key=key)
            if rec is None:
                skipped += 1
            else:
                created.append(rec)
        for e in db.scalars(select(JiraWebhookEventRecord).where(
                JiraWebhookEventRecord.brief_id == brief.id,
                JiraWebhookEventRecord.flagged_out_of_scope.is_(True))).all():
            if not e.issue_key:
                continue
            scanned += 1
            rec = ScopeCreepService.analyze_work_item(db, brief=brief, title=f"Jira {e.issue_key}: {e.summary}"[:240],
                                                      text=e.summary, source="jira", source_ref=e.issue_key,
                                                      dedupe_key=f"jira:{e.issue_key}")
            if rec is None:
                skipped += 1
            else:
                created.append(rec)
        db.commit()
        fid = brief.freelancer_id or ""
        gh = db.scalars(select(GitHubConnectionRecord).where(GitHubConnectionRecord.freelancer_id == fid)).first()
        jr = db.scalars(select(JiraConnectionRecord).where(JiraConnectionRecord.freelancer_id == fid)).first()
        return ScopeIntegrationScanResponse(
            created=[ScopeCreepService.to_schema(r) for r in created], skipped_duplicates=skipped, scanned=scanned,
            github_connected=gh is not None, jira_connected=jr is not None,
        )

    @staticmethod
    def _github_key(e: GitHubWebhookEventRecord) -> Optional[str]:
        if e.event_type not in {"issues", "pull_request"}:
            return None  # plain pushes are reported as unlinked work but not turned into change requests
        m = re.search(r"#(\d+)", e.payload_summary or "")
        kind = "pr" if e.event_type == "pull_request" else "issue"
        ident = m.group(1) if m else hashlib.sha256((e.payload_summary or "").encode()).hexdigest()[:10]
        return f"github:{(e.repo_full_name or '').lower()}#{kind}{ident}"

    # ------------------------------------------------------------------ workflow

    @staticmethod
    def _transition_error(rec: ChangeRequestRecord, action: str) -> BriefReadyError:
        return BriefReadyError(
            f"Cannot '{action}' a change request whose status is '{rec.status}'.",
            status_code=409, code="change_request_invalid_transition",
        )

    @staticmethod
    def apply_action(db: Session, *, brief: BriefRecord, rec: ChangeRequestRecord, freelancer_id: str,
                     actor_name: Optional[str], payload: ChangeRequestActionInput) -> ChangeRequestSchema:
        action, before = payload.action, rec.status
        note = (payload.note or "").strip() or None
        rate, _cur = ScopeCreepService._rate(db, freelancer_id)

        def set_status(new: str, event: str) -> None:
            rec.status = new
            ScopeCreepService._add_event(db, rec, event, "freelancer", actor_name=actor_name, from_status=before,
                                         to_status=new, note=note)

        if action == "update_estimate":
            if rec.status in FINAL_STATUSES or rec.status == "in_scope":
                raise ScopeCreepService._transition_error(rec, action)
            if payload.estimated_additional_hours is None:
                raise BriefReadyError("Provide the estimated additional hours.", status_code=422, code="validation_error")
            hours = round(float(payload.estimated_additional_hours), 1)
            rec.estimated_additional_hours = hours
            rec.estimated_additional_cost = round(hours * rate, 2)
            rec.estimate_basis = "freelancer" if hours > 0 else ""
            dmin, dmax = max(1, math.ceil(hours / 8.0)), max(1, math.ceil(hours / 5.0))
            rec.deadline_impact = (payload.deadline_impact or (f"+{dmin}-{dmax} working days (estimate)" if hours else "No change"))[:190]
            if rec.status == "awaiting_client":
                rec.revision = (rec.revision or 1) + 1
            ScopeCreepService._add_event(db, rec, "estimate_updated", "freelancer", actor_name=actor_name,
                                         from_status=before, to_status=rec.status,
                                         note=note or f"{hours:g} h, {rec.currency_code} {rec.estimated_additional_cost:,.0f}")
        elif action == "send_to_client":
            if rec.status not in {"proposed", "needs_clarification", "clarification_requested"}:
                raise ScopeCreepService._transition_error(rec, action)
            available, *_ = ScopeCreepService._estimate_meta(rec)
            if rec.classification == "OUT_OF_SCOPE" and not available:
                raise BriefReadyError(
                    "Add an effort estimate before sending this change request to the client.",
                    status_code=409, code="change_request_needs_freelancer_review",
                )
            if before == "clarification_requested":
                rec.revision = (rec.revision or 1) + 1
            rec.freelancer_response = note or rec.freelancer_response
            rec.freelancer_decision = "sent"
            rec.client_decision = "pending"
            set_status("awaiting_client", "sent_to_client")
        elif action == "record_client_approval":
            if rec.status not in OPEN_STATUSES:
                raise ScopeCreepService._transition_error(rec, action)
            rec.client_decision = "approved"
            rec.client_response = note or rec.client_response
            set_status("approved", "client_approval_recorded")
            ScopeCreepService._apply_approval(db, brief=brief, rec=rec, freelancer_id=freelancer_id, actor="freelancer")
        elif action == "reject":
            if rec.status not in OPEN_STATUSES:
                raise ScopeCreepService._transition_error(rec, action)
            rec.freelancer_decision = "rejected"
            set_status("rejected", "rejected")
        elif action == "withdraw":
            if rec.status in {"approved", "withdrawn"}:
                raise ScopeCreepService._transition_error(rec, action)
            set_status("withdrawn", "withdrawn")
        elif action == "mark_in_scope":
            if rec.status in FINAL_STATUSES:
                raise ScopeCreepService._transition_error(rec, action)
            rec.classification = "IN_SCOPE"
            rec.estimated_additional_hours = rec.estimated_additional_cost = 0.0
            rec.estimate_basis = ""
            rec.deadline_impact = "No change to the agreed timeline"
            set_status("in_scope", "reclassified_in_scope")
        elif action == "mark_out_of_scope":
            if rec.status in FINAL_STATUSES:
                raise ScopeCreepService._transition_error(rec, action)
            rec.classification = "OUT_OF_SCOPE"
            if not rec.estimate_basis:
                cat, hours, deps, _ = ScopeCreepService._estimate(f"{rec.title} {rec.request_text}")
                if cat:
                    rec.estimated_additional_hours = hours
                    rec.estimated_additional_cost = round(hours * rate, 2)
                    rec.estimate_basis = f"rules:{cat}"
                    rec.dependencies_json = deps
                    dmin, dmax = max(1, math.ceil(hours / 8.0)), max(1, math.ceil(hours / 5.0))
                    rec.deadline_impact = f"+{dmin}-{dmax} working days (estimate)"
                else:
                    rec.deadline_impact = "Needs an estimate from the freelancer"
            set_status("proposed", "reclassified_out_of_scope")
        elif action == "reopen":
            if rec.status not in {"rejected", "withdrawn", "in_scope"}:
                raise ScopeCreepService._transition_error(rec, action)
            rec.revision = (rec.revision or 1) + 1
            rec.freelancer_decision = rec.client_decision = "pending"
            new = {"IN_SCOPE": "in_scope", "AMBIGUOUS": "needs_clarification"}.get(rec.classification, "proposed")
            if new == "in_scope":
                new = "needs_clarification"
                rec.classification = "AMBIGUOUS"
            set_status(new, "reopened")
        rec.updated_at = _now_iso()
        db.commit()
        db.refresh(rec)
        return ScopeCreepService.to_schema(rec)

    @staticmethod
    def client_decide(db: Session, *, brief: BriefRecord, rec: ChangeRequestRecord, client_name: Optional[str],
                      decision: Literal["accept", "reject", "request_clarification"],
                      note: Optional[str]) -> ClientChangeRequestItemSchema:
        if rec.status != "awaiting_client":
            raise BriefReadyError(
                "This change request is not waiting for your decision.",
                status_code=409, code="change_request_not_pending",
            )
        before = rec.status
        note = (note or "").strip() or None
        rec.client_response = note
        if decision == "accept":
            rec.client_decision = "approved"
            rec.status = "approved"
        elif decision == "reject":
            rec.client_decision = "rejected"
            rec.status = "rejected"
        else:
            if not note:
                raise BriefReadyError("Tell the freelancer what needs clarifying.", status_code=422,
                                      code="validation_error")
            rec.client_decision = "clarification_requested"
            rec.status = "clarification_requested"
        ScopeCreepService._add_event(db, rec, f"client_{decision}", "client", actor_name=client_name,
                                     from_status=before, to_status=rec.status, note=note)
        if rec.status == "approved":
            ScopeCreepService._apply_approval(db, brief=brief, rec=rec, freelancer_id=brief.freelancer_id or "",
                                              actor="client")
        rec.updated_at = _now_iso()
        db.commit()
        db.refresh(rec)
        return ScopeCreepService.to_client_schema(rec)

    @staticmethod
    def _apply_approval(db: Session, *, brief: BriefRecord, rec: ChangeRequestRecord, freelancer_id: str,
                        actor: str) -> None:
        """Approved additions become a confirmed requirement + accepted scenario + new agreement version."""
        if rec.classification == "IN_SCOPE" or rec.resulting_version_number is not None:
            return
        now = _now_iso()
        next_pos = len(brief.requirements)
        existing_codes = {(r.requirement_code or "").upper() for r in brief.requirements}
        n = next_pos + 1
        while f"BR-{n:03d}" in existing_codes:
            n += 1
        next_code = f"BR-{n:03d}"
        db.add(RequirementRecord(
            id=_uid("req"), brief_id=brief.id, position=next_pos, requirement_code=next_code,
            title=rec.title[:280], explanation=rec.request_text, category="confirmed",
            source_evidence=rec.request_text[:400], evidence_source="client_questionnaire",
            verification_status="confirmed", impact_level="medium", scope_bucket="should_have",
            dependencies_json=[], origin="user_edited", created_at=now, updated_at=now,
            confirmation_history_json=[{"action": "change_request_approved", "changeRequestId": rec.id,
                                        "actor": actor, "timestamp": now}],
        ))
        db.add(ScenarioRecord(
            id=_uid("scn"), brief_id=brief.id, title=f"Approved CR: {rec.title}"[:240],
            original_summary=f"Original approved scope v{brief.current_agreement_version or 1}",
            proposed_change=rec.request_text, created_at=now, status="accepted",
            added_requirements_json=[f"{next_code}: {rec.title}"], removed_requirements_json=[],
            modified_requirements_json=[], affected_components_json=list(rec.dependencies_json or []),
            dependencies_json=[], new_decisions_required_json=[], possible_risks_json=list(rec.risks_json or []),
            questions_for_client_json=[],
            consequence_summary=(f"Approved change adds +{rec.estimated_additional_hours:g}h "
                                 f"({rec.currency_code} {rec.estimated_additional_cost:,.0f} est.)."),
            estimated_debt_delta=0,
        ))
        rec.related_requirement_codes_json = list(dict.fromkeys([*(rec.related_requirement_codes_json or []), next_code]))
        db.flush()
        db.refresh(brief)
        new_ver = AgreementService.create_version(
            db, brief=brief, freelancer_id=freelancer_id,
            change_summary=f"Change request {rec.id} approved: {rec.title}",
        )
        rec.resulting_version_number = new_ver.version_number
        ScopeCreepService._add_event(db, rec, "agreement_version_created", "system",
                                     to_status=rec.status, note=f"Agreement v{new_ver.version_number} created with {next_code}.")

    @staticmethod
    def decide_request(db: Session, *, brief: BriefRecord, change_req: ChangeRequestRecord, freelancer_id: str,
                       payload: DecideChangeRequestInput) -> ChangeRequestSchema:
        """Legacy endpoint: maps approve/reject onto the new workflow actions."""
        action = "record_client_approval" if payload.decision == "approved" else "reject"
        if change_req.status == "in_scope" and action == "record_client_approval":
            raise ScopeCreepService._transition_error(change_req, action)
        return ScopeCreepService.apply_action(
            db, brief=brief, rec=change_req, freelancer_id=freelancer_id, actor_name=None,
            payload=ChangeRequestActionInput(action=action),
        )
