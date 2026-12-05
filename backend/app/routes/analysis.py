from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from ..auth_deps import get_current_freelancer, get_owned_brief_or_404
from ..database import get_db
from ..models import BriefRecord, FreelancerRecord, ScenarioRecord
from ..schemas import (
    AnalyzeBriefRequest,
    BriefHealthCheckSchema,
    CompareScopeRequest,
    ProjectBriefSchema,
    ScopeScenarioSchema,
)
from ..services.clarity_loop_service import ClarityLoopService
from ..services.comparison_service import ComparisonService
from ..services.extraction_service import ExtractionService, build_final_brief
from ..services.mapper import brief_record_to_schema, schema_to_brief_record
from ..services.scoring_service import ScoringService

router = APIRouter(prefix="/api", tags=["analysis"])


@router.post(
    "/briefs/analyze",
    response_model=ProjectBriefSchema,
    status_code=status.HTTP_201_CREATED,
)
def analyze_new_brief(
    payload: AnalyzeBriefRequest,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> ProjectBriefSchema:
    extractor = ExtractionService()
    brief_schema = extractor.analyze_request(payload)
    record = schema_to_brief_record(brief_schema, freelancer_id=current_freelancer.id)
    ClarityLoopService().ensure_clarifications_for_brief(record)
    db.add(record)
    db.commit()
    db.refresh(record)
    return brief_record_to_schema(record)


@router.post(
    "/briefs/{brief_id}/scenarios/compare",
    response_model=ScopeScenarioSchema,
    status_code=status.HTTP_201_CREATED,
)
def compare_scope_versions(
    brief_id: str,
    payload: CompareScopeRequest,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> ScopeScenarioSchema:
    record = get_owned_brief_or_404(db, brief_id, current_freelancer.id)

    brief_schema = brief_record_to_schema(record)
    comparator = ComparisonService()
    scenario = comparator.compare_versions(
        brief=brief_schema,
        title=payload.title,
        original_summary=payload.original_summary,
        proposed_change=payload.proposed_change,
        mode=payload.mode,
    )

    record.scenarios.insert(
        0,
        ScenarioRecord(
            id=scenario.id,
            brief_id=brief_id,
            title=scenario.title,
            original_summary=scenario.original_summary,
            proposed_change=scenario.proposed_change,
            created_at=scenario.created_at,
            status=scenario.status,
            added_requirements_json=scenario.added_requirements,
            removed_requirements_json=scenario.removed_requirements,
            modified_requirements_json=scenario.modified_requirements,
            affected_components_json=scenario.affected_components,
            dependencies_json=scenario.dependencies,
            new_decisions_required_json=scenario.new_decisions_required,
            possible_risks_json=scenario.possible_risks,
            questions_for_client_json=scenario.questions_for_client,
            consequence_summary=scenario.consequence_summary,
            estimated_debt_delta=scenario.estimated_debt_delta,
        ),
    )
    record.updated_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    db.commit()
    return scenario


@router.get("/briefs/{brief_id}/health-check", response_model=BriefHealthCheckSchema)
def get_brief_health_check(
    brief_id: str,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> BriefHealthCheckSchema:
    record = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    brief_schema = brief_record_to_schema(record)
    return ScoringService.evaluate_health_check(brief_schema)


@router.post("/briefs/{brief_id}/final-brief/regenerate", response_model=ProjectBriefSchema)
def regenerate_final_brief(
    brief_id: str,
    current_freelancer: FreelancerRecord = Depends(get_current_freelancer),
    db: Session = Depends(get_db),
) -> ProjectBriefSchema:
    record = get_owned_brief_or_404(db, brief_id, current_freelancer.id)
    brief_schema = brief_record_to_schema(record)
    regenerated = build_final_brief(
        name=brief_schema.name,
        client_name=brief_schema.client_name,
        project_context=brief_schema.project_context,
        requirements=brief_schema.requirements,
        decisions=brief_schema.decisions,
    )
    record.final_brief_json = regenerated.model_dump(by_alias=True)
    record.updated_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    db.commit()
    db.refresh(record)
    return brief_record_to_schema(record)
