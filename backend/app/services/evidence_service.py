import re
import uuid
from typing import Optional
from ..schemas import EvidenceSpanSchema, RequirementItemSchema


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def find_quote_span(source_text: str, quote: Optional[str]) -> tuple[Optional[int], Optional[int], bool]:
    """
    Locate a supporting quote inside the original client request.
    Returns (start_index, end_index, verified).
    """
    if not quote or not quote.strip():
        return None, None, False

    cleaned = quote.strip().strip('"').strip("'")
    if len(cleaned) < 4:
        return None, None, False

    idx = source_text.lower().find(cleaned.lower())
    if idx != -1:
        return idx, idx + len(cleaned), True

    # Whitespace-normalized regex fallback so minor line breaks/spaces still match exact words
    tokens = [re.escape(tok) for tok in cleaned.split() if tok]
    if len(tokens) >= 2:
        pattern = r"\s+".join(tokens)
        match = re.search(pattern, source_text, flags=re.IGNORECASE)
        if match:
            return match.start(), match.end(), True

    return None, None, False


class EvidenceService:
    """
    Anti-hallucination verification gate:
    - Every 'confirmed' requirement MUST have verifiable evidence in raw_client_request.
    - If evidence cannot be verified in the original text, classify it as 'unclear' (needs_review).
    """

    @staticmethod
    def verify_requirements(
        raw_client_request: str,
        requirements: list[RequirementItemSchema],
    ) -> tuple[list[RequirementItemSchema], list[EvidenceSpanSchema]]:
        verified_reqs: list[RequirementItemSchema] = []
        evidence_spans: list[EvidenceSpanSchema] = []

        for req in requirements:
            start_idx, end_idx, found = find_quote_span(raw_client_request, req.source_evidence)
            updated = req.model_copy(deep=True)

            if updated.category == "missing":
                updated.verification_status = "unverified"
                ev_status = "unverified"
                quote_text = "No direct quote found in original request"
                note = "Missing prerequisite identified for client clarification."
            elif found and start_idx is not None and end_idx is not None:
                matched_exact = raw_client_request[start_idx:end_idx]
                updated.source_evidence = matched_exact
                if updated.category == "confirmed":
                    updated.verification_status = "confirmed"
                    ev_status = "verified"
                    note = None
                else:
                    updated.verification_status = "needs_review"
                    ev_status = "partial"
                    note = "Quoted in source text, but scope requires measurable clarification."
                quote_text = matched_exact
            else:
                # Reliability enforcement: unverified confirmed claims are downgraded to unclear!
                if updated.category == "confirmed":
                    updated.category = "unclear"
                updated.verification_status = "needs_review" if updated.source_evidence else "unverified"
                ev_status = "unverified"
                quote_text = updated.source_evidence or "No direct quote found in original request"
                note = "Downgraded from Confirmed: supporting quote could not be verified verbatim in original text."

            verified_reqs.append(updated)
            evidence_spans.append(
                EvidenceSpanSchema(
                    id=_uid("ev"),
                    requirement_id=updated.id,
                    requirement_title=updated.title,
                    quote=quote_text,
                    start_index=start_idx,
                    end_index=end_idx,
                    verification_status=ev_status,
                    note=note,
                )
            )

        return verified_reqs, evidence_spans
