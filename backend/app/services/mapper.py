from ..models import (
    BriefRecord,
    ClientInvitationRecord,
    DecisionRecord,
    EvidenceRecord,
    QuestionRecord,
    RequirementRecord,
    RiskRecord,
    ScenarioRecord,
)
from ..schemas import (
    BudgetPreferenceSchema,
    ClientInvitationSummarySchema,
    ClientQuestionResponseSchema,
    ClientQuestionSchema,
    EvidenceSpanSchema,
    FeaturePrioritySchema,
    FinalBriefContentSchema,
    InvitationAuditLogSchema,
    ProjectBriefSchema,
    QuestionnaireQuestionSchema,
    QuestionOptionSchema,
    RequirementItemSchema,
    RiskContradictionSchema,
    ScopeScenarioSchema,
    UnresolvedDecisionSchema,
)


def brief_record_to_schema(record: BriefRecord) -> ProjectBriefSchema:
    return ProjectBriefSchema(
        id=record.id,
        name=record.name,
        client_name=record.client_name,
        created_at=record.created_at,
        updated_at=record.updated_at,
        status=record.status,  # type: ignore[arg-type]
        is_demo=record.is_demo,
        analysis_mode=record.analysis_mode,  # type: ignore[arg-type]
        raw_client_request=record.raw_client_request,
        project_context=record.project_context,
        target_deadline=record.target_deadline,
        budget_range=record.budget_range,
        requirements=[
            RequirementItemSchema(
                id=r.id,
                title=r.title,
                explanation=r.explanation,
                category=r.category,  # type: ignore[arg-type]
                source_evidence=r.source_evidence,
                evidence_source=getattr(r, "evidence_source", "original_request") or "original_request",  # type: ignore[arg-type]
                verification_status=r.verification_status,  # type: ignore[arg-type]
                impact_level=r.impact_level,  # type: ignore[arg-type]
                scope_bucket=r.scope_bucket,  # type: ignore[arg-type]
                dependencies=list(r.dependencies_json or []),
                origin=r.origin,  # type: ignore[arg-type]
            )
            for r in record.requirements
        ],
        risks=[
            RiskContradictionSchema(
                id=rk.id,
                title=rk.title,
                description=rk.description,
                kind=rk.kind,  # type: ignore[arg-type]
                severity=rk.severity,  # type: ignore[arg-type]
                source_evidence_a=rk.source_evidence_a,
                source_evidence_b=rk.source_evidence_b,
                affected_requirements=list(rk.affected_requirements_json or []),
                resolved=rk.resolved,
            )
            for rk in record.risks
        ],
        evidence=[
            EvidenceSpanSchema(
                id=ev.id,
                requirement_id=ev.requirement_id,
                requirement_title=ev.requirement_title,
                quote=ev.quote,
                start_index=ev.start_index,
                end_index=ev.end_index,
                verification_status=ev.verification_status,  # type: ignore[arg-type]
                evidence_source=getattr(ev, "evidence_source", "original_request") or "original_request",  # type: ignore[arg-type]
                note=ev.note,
            )
            for ev in record.evidence
        ],
        decisions=[
            UnresolvedDecisionSchema(
                id=d.id,
                title=d.title,
                description=d.description,
                impact_level=d.impact_level,  # type: ignore[arg-type]
                dependency_count=d.dependency_count,
                urgency=d.urgency,  # type: ignore[arg-type]
                status=d.status,  # type: ignore[arg-type]
                affected_component=d.affected_component,
                recommended_action=d.recommended_action,
                resolved_answer=d.resolved_answer,
            )
            for d in record.decisions
        ],
        questions=[
            ClientQuestionSchema(
                id=q.id,
                question=q.question,
                why_it_matters=q.why_it_matters,
                affected_requirement=q.affected_requirement,
                priority=q.priority,  # type: ignore[arg-type]
                suggested_choices=list(q.suggested_choices_json or []),
                status=q.status,  # type: ignore[arg-type]
                confirmed_answer=q.confirmed_answer,
            )
            for q in record.questions
        ],
        scenarios=[
            ScopeScenarioSchema(
                id=sc.id,
                title=sc.title,
                original_summary=sc.original_summary,
                proposed_change=sc.proposed_change,
                created_at=sc.created_at,
                status=sc.status,  # type: ignore[arg-type]
                added_requirements=list(sc.added_requirements_json or []),
                removed_requirements=list(sc.removed_requirements_json or []),
                modified_requirements=list(sc.modified_requirements_json or []),
                affected_components=list(sc.affected_components_json or []),
                dependencies=list(sc.dependencies_json or []),
                new_decisions_required=list(sc.new_decisions_required_json or []),
                possible_risks=list(sc.possible_risks_json or []),
                questions_for_client=list(sc.questions_for_client_json or []),
                consequence_summary=sc.consequence_summary,
                estimated_debt_delta=sc.estimated_debt_delta,
            )
            for sc in record.scenarios
        ],
        final_brief=FinalBriefContentSchema.model_validate(record.final_brief_json),
    )


def schema_to_brief_record(
    brief: ProjectBriefSchema,
    *,
    freelancer_id: str | None = None,
) -> BriefRecord:
    record = BriefRecord(
        id=brief.id,
        freelancer_id=freelancer_id,
        name=brief.name,
        client_name=brief.client_name,
        created_at=brief.created_at,
        updated_at=brief.updated_at,
        status=brief.status,
        is_demo=brief.is_demo,
        analysis_mode=brief.analysis_mode,
        raw_client_request=brief.raw_client_request,
        project_context=brief.project_context,
        target_deadline=brief.target_deadline,
        budget_range=brief.budget_range,
        final_brief_json=brief.final_brief.model_dump(by_alias=True),
    )

    for idx, req in enumerate(brief.requirements):
        record.requirements.append(
            RequirementRecord(
                id=req.id,
                brief_id=brief.id,
                position=idx,
                title=req.title,
                explanation=req.explanation,
                category=req.category,
                source_evidence=req.source_evidence,
                evidence_source=req.evidence_source,
                verification_status=req.verification_status,
                impact_level=req.impact_level,
                scope_bucket=req.scope_bucket,
                dependencies_json=req.dependencies,
                origin=req.origin,
            )
        )

    for rk in brief.risks:
        record.risks.append(
            RiskRecord(
                id=rk.id,
                brief_id=brief.id,
                title=rk.title,
                description=rk.description,
                kind=rk.kind,
                severity=rk.severity,
                source_evidence_a=rk.source_evidence_a,
                source_evidence_b=rk.source_evidence_b,
                affected_requirements_json=rk.affected_requirements,
                resolved=rk.resolved,
            )
        )

    for ev in brief.evidence:
        record.evidence.append(
            EvidenceRecord(
                id=ev.id,
                brief_id=brief.id,
                requirement_id=ev.requirement_id,
                requirement_title=ev.requirement_title,
                quote=ev.quote,
                start_index=ev.start_index,
                end_index=ev.end_index,
                verification_status=ev.verification_status,
                evidence_source=ev.evidence_source,
                note=ev.note,
            )
        )

    for dec in brief.decisions:
        record.decisions.append(
            DecisionRecord(
                id=dec.id,
                brief_id=brief.id,
                title=dec.title,
                description=dec.description,
                impact_level=dec.impact_level,
                dependency_count=dec.dependency_count,
                urgency=dec.urgency,
                status=dec.status,
                affected_component=dec.affected_component,
                recommended_action=dec.recommended_action,
                resolved_answer=dec.resolved_answer,
            )
        )

    for q in brief.questions:
        record.questions.append(
            QuestionRecord(
                id=q.id,
                brief_id=brief.id,
                question=q.question,
                why_it_matters=q.why_it_matters,
                affected_requirement=q.affected_requirement,
                priority=q.priority,
                suggested_choices_json=q.suggested_choices,
                status=q.status,
                confirmed_answer=q.confirmed_answer,
            )
        )

    for sc in brief.scenarios:
        record.scenarios.append(
            ScenarioRecord(
                id=sc.id,
                brief_id=brief.id,
                title=sc.title,
                original_summary=sc.original_summary,
                proposed_change=sc.proposed_change,
                created_at=sc.created_at,
                status=sc.status,
                added_requirements_json=sc.added_requirements,
                removed_requirements_json=sc.removed_requirements,
                modified_requirements_json=sc.modified_requirements,
                affected_components_json=sc.affected_components,
                dependencies_json=sc.dependencies,
                new_decisions_required_json=sc.new_decisions_required,
                possible_risks_json=sc.possible_risks,
                questions_for_client_json=sc.questions_for_client,
                consequence_summary=sc.consequence_summary,
                estimated_debt_delta=sc.estimated_debt_delta,
            )
        )

    return record


def invitation_record_to_schema(inv: ClientInvitationRecord) -> ClientInvitationSummarySchema:
    questions = [
        QuestionnaireQuestionSchema(
            id=q.id,
            category=q.category,  # type: ignore[arg-type]
            question_type=q.question_type,  # type: ignore[arg-type]
            prompt=q.prompt,
            helper_text=q.helper_text,
            required=q.required,
            linked_requirement_id=q.linked_requirement_id,
            options=[
                QuestionOptionSchema(
                    id=opt.id,
                    label=opt.label,
                    value=opt.value,
                    is_special=opt.is_special,
                )
                for opt in q.options
            ],
        )
        for q in inv.questions
    ]

    responses = [
        ClientQuestionResponseSchema(
            question_id=r.question_id,
            selected_options=list(r.selected_options_json or []),
            other_text=r.other_text,
            text_answer=r.text_answer,
            answered_at=r.answered_at,
        )
        for r in inv.responses
    ]

    priorities = [
        FeaturePrioritySchema(
            id=fp.id,
            requirement_id=fp.requirement_id,
            feature_title=fp.feature_title,
            feature_description=fp.feature_description,
            suggested_priority=fp.suggested_priority,  # type: ignore[arg-type]
            client_priority=fp.client_priority,  # type: ignore[arg-type]
            client_note=fp.client_note,
            origin=fp.origin,  # type: ignore[arg-type]
        )
        for fp in inv.feature_priorities
    ]

    budget = None
    if inv.budget_preference is not None:
        bp = inv.budget_preference
        budget = BudgetPreferenceSchema(
            approximate_budget=bp.approximate_budget,
            budget_flexibility=bp.budget_flexibility,  # type: ignore[arg-type]
            preferred_timeline=bp.preferred_timeline,
            willing_to_phase=bp.willing_to_phase,  # type: ignore[arg-type]
            essential_over_optional=bp.essential_over_optional,  # type: ignore[arg-type]
            additional_notes=bp.additional_notes,
            mismatch_warnings=list(bp.mismatch_warnings_json or []),
            updated_at=bp.updated_at,
        )

    total_q = len(questions)
    answered_q = len({r.question_id for r in responses if r.selected_options or (r.text_answer and r.text_answer.strip())})
    completion = round((answered_q / total_q) * 100) if total_q > 0 else 100

    normalized_status = (
        "pending"
        if inv.status == "active"
        else "used"
        if inv.status == "submitted"
        else inv.status
    )

    audit_logs = [
        InvitationAuditLogSchema(
            id=log.id,
            event_type=log.event_type,
            actor=log.actor,
            detail=log.detail,
            created_at=log.created_at,
        )
        for log in getattr(inv, "audit_logs", [])
    ]

    return ClientInvitationSummarySchema(
        id=inv.id,
        brief_id=inv.brief_id,
        client_name=inv.client_name,
        client_email=inv.client_email,
        token_prefix=inv.token_prefix,
        require_email_otp=inv.require_email_otp,
        otp_verified=inv.otp_verified,
        status=normalized_status,  # type: ignore[arg-type]
        developer_review_status=inv.developer_review_status,  # type: ignore[arg-type]
        created_at=inv.created_at,
        expires_at=inv.expires_at,
        submitted_at=inv.submitted_at,
        revoked_at=inv.revoked_at,
        reviewed_at=inv.reviewed_at,
        project_summary_for_client=inv.project_summary_for_client,
        total_questions=total_q,
        answered_questions=answered_q,
        completion_percent=completion,
        questions=questions,
        responses=responses,
        feature_priorities=priorities,
        budget_preference=budget,
        audit_logs=audit_logs,
    )
