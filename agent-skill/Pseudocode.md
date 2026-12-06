# AI Test Generator – Pseudocode

## 1. Input

- API Specification
- Target API (HTTP Method, Endpoint)
- Functional Requirements
- Security Requirements
- User Constraints

## 2. Output

- AI-generated Test Cases
- Requirement Traceability
- Coverage Summary
- Unresolved Requirements (TBD)

## 3. Pseudocode

```text
ALGORITHM API_Test_Generator

INPUT:
    api_specification
    target_api
    functional_requirements
    security_requirements
    user_constraints

OUTPUT:
    generated_test_cases
    coverage_summary
    unresolved_requirements

BEGIN

    IF required_input_is_missing THEN
        REQUEST missing_information
        RETURN WAITING_FOR_INPUT
    END IF

    analysis_results ← EMPTY
    unresolved_requirements ← EMPTY

    // Step 1: API Contract Analysis
    contract ← Analyze_API_Contract(
        api_specification,
        target_api,
        functional_requirements,
        security_requirements
    )

    RECORD requirement_sources
    RECORD unresolved_constraints AS TBD
    WAIT_FOR_HUMAN_REVIEW(contract)

    // Step 2: Domain Partitioning and BVA
    partitions ← EMPTY

    FOR EACH parameter IN contract DO
        valid_domains ← Identify_Valid_Partitions(parameter)
        invalid_domains ← Identify_Invalid_Partitions(parameter)
        boundaries ← Identify_Boundary_Values(parameter)

        ADD valid_domains, invalid_domains,
            boundaries TO partitions
    END FOR

    WAIT_FOR_HUMAN_REVIEW(partitions)

    // Step 3: State Transition Analysis
    IF state_machine_is_applicable THEN
        states ← Identify_States(contract)
        transitions ← Analyze_Transitions(states)
        CHECK actors, guards AND postconditions
    ELSE
        transitions ← Analyze_CRUD_Postconditions(contract)
        MARK formal_state_transition AS NOT_APPLICABLE
    END IF

    WAIT_FOR_HUMAN_REVIEW(transitions)

    // Step 4: Security Analysis
    security_scenarios ← EMPTY

    FOR EACH requirement IN security_requirements DO
        IF requirement_is_applicable THEN
            scenario ← Analyze_Security_Requirement(
                requirement, contract
            )
            ADD scenario TO security_scenarios
        ELSE
            RECORD applicability_reason
        END IF
    END FOR

    WAIT_FOR_HUMAN_REVIEW(security_scenarios)

    // Step 5: Schema Analysis
    schema_assertions ← Analyze_Response_Schema(
        api_specification,
        contract
    )

    MARK unsupported_assertions AS TBD

    WAIT_FOR_HUMAN_REVIEW(schema_assertions)

    // Step 6: Test Case Generation
    analysis_results ← Combine_Approved_Results(
        contract,
        partitions,
        transitions,
        security_scenarios,
        schema_assertions
    )

    generated_test_cases ← EMPTY

    FOR EACH scenario IN analysis_results DO

        test_case ← Generate_Test_Case(
            scenario,
            user_constraints
        )

        ASSIGN unique_test_case_id

        INCLUDE requirement_reference,
                objective,
                preconditions,
                test_data,
                test_steps,
                expected_result

        IF oracle_is_insufficient THEN
            MARK test_case AS TBD
        END IF

        ADD test_case TO generated_test_cases

    END FOR

    WAIT_FOR_HUMAN_REVIEW(generated_test_cases)

    // Step 7: Quality Check and Handover
    quality_issues ← Check_Test_Case_Quality(
        generated_test_cases
    )

    duplicates ← Identify_Duplicate_Cases(
        generated_test_cases
    )

    coverage_summary ← Evaluate_Coverage(
        generated_test_cases,
        analysis_results
    )

    RECORD proposed_corrections
    RECORD coverage_gaps
    RECORD unresolved_requirements
    PRESERVE original_AI_generated_cases

    WAIT_FOR_HUMAN_REVIEW(
        quality_issues,
        coverage_summary
    )

    RETURN generated_test_cases,
           coverage_summary,
           unresolved_requirements

END
```

## 4. Human Review Procedure

```text
PROCEDURE WAIT_FOR_HUMAN_REVIEW(result)

BEGIN

    PRESENT result AND unresolved_issues TO user

    IF user_requests_revision THEN
        REVISE current_step
        REQUEST human_review_again
    ELSE IF user_approves AND requests_next_step THEN
        CONTINUE
    ELSE
        PAUSE workflow
    END IF

END
```

## 5. Design Principles

- Test cases must be traceable to documented requirements.
- Unsupported assumptions must be marked as TBD.
- Only approved analysis results are used for test generation.
- Human review is required after every processing step.
- Duplicate cases and coverage gaps must be identified.
- The original AI-generated test cases must be preserved.
- The generator does not automatically execute API tests.

## 6. Implementation

The proposed generator is implemented as a reusable Agent Skill:

`.agents/skills/api-test-generator/SKILL.md`

The skill separates API test design from test execution and supports human-in-the-loop collaboration throughout the generation process.