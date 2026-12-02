from ghost_ai.learning.federated_simulation import ExperimentConfig, run_federated_experiment


def test_federated_experiment_is_reproducible_and_reports_limits() -> None:
    config = ExperimentConfig(seed=7, clients=4, samples_per_client=40, rounds=8, local_epochs=2)
    first = run_federated_experiment(config).to_dict()
    second = run_federated_experiment(config).to_dict()
    assert first == second
    assert 0.0 <= first["centralized_accuracy"] <= 1.0
    assert 0.0 <= first["federated_accuracy"] <= 1.0
    assert first["update_bytes"] > 0
    assert first["raw_data_bytes_if_centralized"] > 0
    assert first["data_stays_on_clients"] is True
    assert first["cryptographic_privacy"] is False
    assert first["release_status"] == "research_simulation_only"


def test_invalid_configuration_is_rejected() -> None:
    try:
        run_federated_experiment(ExperimentConfig(clients=1))
    except ValueError as exc:
        assert "two clients" in str(exc)
    else:
        raise AssertionError("invalid configuration should be rejected")
