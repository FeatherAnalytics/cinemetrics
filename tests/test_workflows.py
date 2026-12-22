"""Publication must stay downstream of the checks that validate its inputs."""

from pathlib import Path

import yaml

WORKFLOWS = Path(__file__).resolve().parents[1] / ".github" / "workflows"


def workflow(name: str) -> dict:
    config = yaml.safe_load((WORKFLOWS / name).read_text())
    # YAML 1.1 treats the unquoted event key "on" as true.
    if True in config:
        config["on"] = config.pop(True)
    return config


def test_only_recovery_steps_can_run_after_a_nightly_failure() -> None:
    steps = workflow("update-data.yml")["jobs"]["update"]["steps"]
    # Status functions override GitHub's implicit success check.
    overrides = {
        step["name"]
        for step in steps
        if any(fn in step.get("if", "") for fn in ("cancelled(", "failure(", "always("))
    }
    assert overrides == {"Fetch candidates", "Save API cache", "Open an issue on failure"}
    assert all("continue-on-error" not in step for step in steps)


def test_nightly_checks_the_new_evaluation_before_pushing() -> None:
    steps = workflow("update-data.yml")["jobs"]["update"]["steps"]
    commands = "\n".join(step.get("run", "") for step in steps)
    evaluate = commands.index("scripts/eval_recs.py")
    refresh = commands.index("scripts/update_doc_stats.py\n")
    check = commands.index("scripts/update_doc_stats.py --check")
    dispatch = commands.index(
        "gh workflow run deploy.yml --ref final-cut -f refresh_embeddings=true"
    )
    assert evaluate < refresh < check < commands.index("git push") < dispatch
    assert "scripts/upload_r2.py" not in commands


def test_deploy_requires_ci_for_push_and_manual_runs() -> None:
    deploy = workflow("deploy.yml")
    jobs = deploy["jobs"]
    assert deploy["on"]["push"]["branches"] == ["final-cut"]
    refresh = deploy["on"]["workflow_dispatch"]["inputs"]["refresh_embeddings"]
    assert refresh["type"] == "boolean"
    assert refresh["default"] is False
    ci = workflow("ci.yml")
    assert {"workflow_call", "workflow_dispatch", "pull_request"} <= ci["on"].keys()
    assert jobs["ci"]["uses"] == "./.github/workflows/ci.yml"
    assert jobs["build"]["needs"] == "ci"
    assert jobs["deploy"]["needs"] == "build"
    for job in ("ci", "build", "deploy"):
        assert "if" not in jobs[job]
        assert "continue-on-error" not in jobs[job]
    steps = jobs["build"]["steps"]
    upload = next(s for s in steps if "scripts/upload_r2.py" in s.get("run", ""))
    assert upload["if"] == "inputs.refresh_embeddings"


def test_ci_requires_a_clean_build_and_current_figures() -> None:
    data = workflow("ci.yml")["jobs"]["data"]
    assert "if" not in data
    assert "continue-on-error" not in data
    steps = data["steps"]
    assert all("if" not in step and "continue-on-error" not in step for step in steps)
    commands = "\n".join(step.get("run", "") for step in steps)
    build = commands.index("dbt build --profiles-dir .")
    check = commands.index("scripts/update_doc_stats.py --check")
    diff = commands.index("git diff --exit-code")
    assert build < check < commands.index("scripts/export_web.py") < diff
    assert commands.count("scripts/update_doc_stats.py") == 1
