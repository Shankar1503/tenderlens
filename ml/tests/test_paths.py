from tenderlens_ml import paths


def test_data_folders_exist() -> None:
    for folder in (paths.RAW_DIR, paths.INTERIM_DIR, paths.PROCESSED_DIR):
        assert folder.is_dir()
