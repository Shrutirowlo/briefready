import json
from typing import Optional
from google import genai
from google.genai import types
from pydantic import ValidationError

from ..config import Settings, get_settings
from ..exceptions import GeminiAPIError, GeminiUnavailableError
from ..schemas import (
    GeminiClarityEvaluationOutput,
    GeminiExtractionOutput,
    GeminiQuestionnaireOutput,
    GeminiReanalysisOutput,
    GeminiScopeComparisonOutput,
)


EXTRACTION_SYSTEM_PROMPT = """You are BriefReady, a senior technical product analyst.
Your job is to extract structured project requirements from an unstructured client message.

STRICT RELIABILITY RULES:
1. NEVER invent or assume client requirements that were not asked for.
2. For every requirement classified as "confirmed", you MUST copy an EXACT verbatim substring from the original client text into "source_evidence".
3. If a clause is subjective, ambiguous, or incomplete (e.g. "simple", "fast", "AI-powered", "maybe later", conflicting expectations), classify it as "unclear".
4. Missing critical project decisions (such as authentication method, user roles, timeline, hosting/integrations, billing rules, or data import format) MUST be flagged as "missing" with source_evidence=null AND turned into prioritized client questions.
5. Detect contradictions (e.g., "super lean MVP in 2 weeks" alongside "live GPS map + custom ERP sync") and include both conflicting verbatim quotes in source_evidence_a and source_evidence_b.
6. Output valid JSON matching the exact schema."""

COMPARISON_SYSTEM_PROMPT = """You are BriefReady's Scope Time Machine analyst.
Compare Version A (Baseline Scope) and Version B (Proposed Scope Change) for a software project.
Identify:
- added_requirements: concrete capabilities added in Version B
- removed_requirements: capabilities dropped from Version A
- modified_requirements: existing requirements whose behavior, data model, or UX changes
- affected_components: system modules impacted
- dependencies: upstream/downstream technical dependencies
- new_decisions_required: decisions the client must make before build
- possible_risks: schedule, technical, or scope risks
- questions_for_client: crisp clarification questions
- consequence_summary: concise 1-2 sentence summary of the impact
- estimated_debt_delta: integer change in assumption debt (-25 to +35)"""


class GeminiService:
    def __init__(self, settings: Optional[Settings] = None):
        self.settings = settings or get_settings()

    def ensure_available(self) -> None:
        if not self.settings.is_gemini_configured:
            raise GeminiUnavailableError()

    def _get_client(self) -> genai.Client:
        self.ensure_available()
        return genai.Client(api_key=self.settings.gemini_api_key.strip())

    def extract_brief(
        self,
        *,
        name: str,
        client_name: str,
        raw_client_request: str,
        project_context: Optional[str] = None,
        target_deadline: Optional[str] = None,
        budget_range: Optional[str] = None,
    ) -> GeminiExtractionOutput:
        client = self._get_client()
        user_prompt = (
            f"Project Name: {name}\n"
            f"Client Name: {client_name}\n"
            f"Project Context: {project_context or 'Not provided'}\n"
            f"Target Deadline: {target_deadline or 'Not provided'}\n"
            f"Budget Range: {budget_range or 'Not provided'}\n\n"
            f"ORIGINAL CLIENT REQUEST:\n\"\"\"\n{raw_client_request}\n\"\"\""
        )

        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=EXTRACTION_SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=GeminiExtractionOutput,
                    temperature=0.1,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiAPIError("Gemini returned an empty response.")
            return GeminiExtractionOutput.model_validate_json(text)
        except (GeminiUnavailableError, GeminiAPIError):
            raise
        except (ValidationError, json.JSONDecodeError) as exc:
            raise GeminiAPIError(f"Gemini returned invalid structured JSON: {exc}") from exc
        except Exception as exc:
            raise GeminiAPIError(f"Gemini API call failed: {exc}") from exc

    def compare_scopes(
        self,
        *,
        project_name: str,
        title: str,
        original_summary: str,
        proposed_change: str,
    ) -> GeminiScopeComparisonOutput:
        client = self._get_client()
        user_prompt = (
            f"Project: {project_name}\n"
            f"Change Title: {title}\n\n"
            f"VERSION A (BASELINE):\n{original_summary}\n\n"
            f"VERSION B (PROPOSED):\n{proposed_change}"
        )

        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=COMPARISON_SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=GeminiScopeComparisonOutput,
                    temperature=0.15,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiAPIError("Gemini returned an empty scope comparison.")
            return GeminiScopeComparisonOutput.model_validate_json(text)
        except (GeminiUnavailableError, GeminiAPIError):
            raise
        except (ValidationError, json.JSONDecodeError) as exc:
            raise GeminiAPIError(f"Gemini scope comparison JSON error: {exc}") from exc
        except Exception as exc:
            raise GeminiAPIError(f"Gemini scope comparison call failed: {exc}") from exc

    def generate_questionnaire(
        self,
        *,
        project_name: str,
        client_name: str,
        project_context: Optional[str],
        requirements_summary: str,
        gaps_summary: str,
    ) -> GeminiQuestionnaireOutput:
        client = self._get_client()
        system_prompt = (
            "You are BriefReady's Client Onboarding Designer. "
            "Generate a concise, friendly, context-aware clarification questionnaire for a non-technical client. "
            "Use short single_select or multi_select questions whenever possible (avoid long open text). "
            "Only include relevant categories from: objectives, design, functionality, authentication, payments, integrations, delivery, content, budget, project_specific. "
            "Include 'Not sure yet', 'Other', or 'Not applicable' options where appropriate (marked is_special=true). "
            "Do NOT ask irrelevant questions."
        )
        user_prompt = (
            f"Project: {project_name}\nClient: {client_name}\nContext: {project_context or 'N/A'}\n\n"
            f"Extracted Requirements:\n{requirements_summary}\n\n"
            f"Unclear/Missing Gaps & Contradictions:\n{gaps_summary}"
        )
        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=GeminiQuestionnaireOutput,
                    temperature=0.2,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiAPIError("Gemini returned an empty questionnaire response.")
            return GeminiQuestionnaireOutput.model_validate_json(text)
        except (GeminiUnavailableError, GeminiAPIError):
            raise
        except (ValidationError, json.JSONDecodeError) as exc:
            raise GeminiAPIError(f"Gemini questionnaire JSON error: {exc}") from exc
        except Exception as exc:
            raise GeminiAPIError(f"Gemini questionnaire call failed: {exc}") from exc

    def reanalyze_with_responses(
        self,
        *,
        project_name: str,
        client_name: str,
        raw_client_request: str,
        current_requirements_text: str,
        questionnaire_answers_text: str,
        feature_priorities_text: str,
        budget_text: str,
    ) -> GeminiReanalysisOutput:
        client = self._get_client()
        system_prompt = (
            "You are BriefReady's Senior Scope Reanalysis Engine. "
            "Update project requirements using BOTH the original client request and the newly submitted Client Clarification Questionnaire responses. "
            "RULES: "
            "1. Never invent unrequested features. "
            "2. Requirements confirmed by the questionnaire must cite the client's answer in source_evidence. "
            "3. Requirements confirmed in the original request must keep their original verbatim quote. "
            "4. Detect conflicts between the original request and questionnaire answers, or between Must-Have features and strict budget/timeline. "
            "5. Never fabricate exact dollar development costs. "
            "6. Generate follow-up questions ONLY for items still answered 'Not sure yet' or 'Need More Information' or conflicting."
        )
        user_prompt = (
            f"Project: {project_name} ({client_name})\n\n"
            f"ORIGINAL CLIENT REQUEST:\n{raw_client_request}\n\n"
            f"CURRENT REQUIREMENTS:\n{current_requirements_text}\n\n"
            f"CLIENT QUESTIONNAIRE ANSWERS:\n{questionnaire_answers_text}\n\n"
            f"FEATURE PRIORITIES SELECTED BY CLIENT:\n{feature_priorities_text}\n\n"
            f"BUDGET & TIMELINE PREFERENCES:\n{budget_text}"
        )
        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=GeminiReanalysisOutput,
                    temperature=0.1,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiAPIError("Gemini returned an empty reanalysis response.")
            return GeminiReanalysisOutput.model_validate_json(text)
        except (GeminiUnavailableError, GeminiAPIError):
            raise
        except (ValidationError, json.JSONDecodeError) as exc:
            raise GeminiAPIError(f"Gemini reanalysis JSON error: {exc}") from exc
        except Exception as exc:
            raise GeminiAPIError(f"Gemini reanalysis call failed: {exc}") from exc

    def evaluate_clarity_loop(
        self,
        *,
        project_name: str,
        client_name: str,
        raw_client_request: str,
        requirements_context: str,
        client_answers_context: str,
    ) -> GeminiClarityEvaluationOutput:
        client = self._get_client()
        system_prompt = (
            "You are BriefReady's Clarity Loop Requirement Resolution Engine. "
            "Evaluate EVERY listed requirement individually against both the immutable ORIGINAL CLIENT REQUEST "
            "and the newly submitted CLIENT ANSWERS. "
            "STRICT RULES:\n"
            "1. Do NOT mark a requirement as 'clarified' merely because an answer exists.\n"
            "2. If a client answer is 'Not sure yet', vague, generic, incomplete, irrelevant, or left unanswered, classify as 'still_unclear' or 'partially_clarified'.\n"
            "3. If a client answer contradicts the original client request OR contradicts another client answer / budget/timeline constraint, classify as 'conflicting'.\n"
            "4. Only mark 'confirmed' if clearly confirmed verbatim in the original request, or 'clarified' if the client response is specific, relevant, non-contradictory, and actionable.\n"
            "5. Always copy verbatim supporting quotes into cited_original_quote and cited_client_quote when available; NEVER invent quotes.\n"
            "6. If status is 'partially_clarified', 'still_unclear', or 'conflicting', generate ONE concise follow_up_question not previously asked, brief follow_up_why, and 2-4 practical follow_up_choices."
        )
        user_prompt = (
            f"Project: {project_name} ({client_name})\n\n"
            f"IMMUTABLE ORIGINAL CLIENT REQUEST:\n{raw_client_request}\n\n"
            f"REQUIREMENTS & PREVIOUSLY ASKED QUESTIONS:\n{requirements_context}\n\n"
            f"SUBMITTED CLIENT QUESTIONNAIRE ANSWERS & PRIORITIES:\n{client_answers_context}"
        )
        try:
            response = client.models.generate_content(
                model=self.settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=GeminiClarityEvaluationOutput,
                    temperature=0.1,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise GeminiAPIError("Gemini returned an empty Clarity Loop evaluation.")
            return GeminiClarityEvaluationOutput.model_validate_json(text)
        except (GeminiUnavailableError, GeminiAPIError):
            raise
        except (ValidationError, json.JSONDecodeError) as exc:
            raise GeminiAPIError(f"Gemini Clarity Loop JSON error: {exc}") from exc
        except Exception as exc:
            raise GeminiAPIError(f"Gemini Clarity Loop call failed: {exc}") from exc
