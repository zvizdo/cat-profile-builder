# Runtime credentials stored in Google Cloud Secret Manager instead of plaintext
# Cloud Run environment variables. The Cloud Run runtime service account receives
# least-privilege `roles/secretmanager.secretAccessor` only on these two secrets.

resource "google_secret_manager_secret" "session_secret" {
  secret_id = "${var.service_name}-session-secret"

  replication {
    auto {}
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "session_secret" {
  secret      = google_secret_manager_secret.session_secret.id
  secret_data = var.session_secret
}

resource "google_secret_manager_secret_iam_member" "session_secret_accessor" {
  secret_id = google_secret_manager_secret.session_secret.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.run.member
}

resource "google_secret_manager_secret" "shelter_password_hmac" {
  secret_id = "${var.service_name}-shelter-password-hmac"

  replication {
    auto {}
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "shelter_password_hmac" {
  secret      = google_secret_manager_secret.shelter_password_hmac.id
  secret_data = var.shelter_password_hmac
}

resource "google_secret_manager_secret_iam_member" "shelter_password_hmac_accessor" {
  secret_id = google_secret_manager_secret.shelter_password_hmac.id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.run.member
}
