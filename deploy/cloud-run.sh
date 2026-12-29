#!/usr/bin/env bash
# Deploy the Kadr backend to Google Cloud Run.
#
# Run from the repo root, in Google Cloud Shell (gcloud is already signed in
# there) or anywhere `gcloud auth login` has been run:
#
#   ./deploy/cloud-run.sh PROJECT_ID [REGION]
#
# Safe to re-run: each step skips work that is already done, and the deploy
# itself creates a new revision of the same service. Cloud Build builds
# backend/Dockerfile, so no local Docker is needed.
#
# Optional environment overrides:
#   SERVICE   Cloud Run service name (default: kadr-api). If Kadr is already
#             deployed under another name, pass that name, or this creates a
#             second service next to it.
#   SECRET    Secret Manager name holding the Gemini key (default:
#             gemini-api-key, the name AuditPilot's deploy script uses, so the
#             two share one key when they live in the same project).
#   ASSUME_YES=1   Don't ask before creating a new service.
set -euo pipefail

PROJECT_ID="${1:?usage: ./deploy/cloud-run.sh PROJECT_ID [REGION]}"
REGION="${2:-us-east1}"
SERVICE="${SERVICE:-kadr-api}"
SECRET="${SECRET:-gemini-api-key}"

if [ ! -f backend/Dockerfile ]; then
  echo "Run this from the repository root." >&2
  exit 1
fi

gcloud config set project "$PROJECT_ID" >/dev/null

echo "Enabling APIs (first run takes a minute)..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com

# Deploying to a name that doesn't exist yet creates a new service with a new
# URL. That is right for a first deploy and wrong if Kadr already runs here
# under another name, so show what exists and ask before creating one.
if ! gcloud run services describe "$SERVICE" --region "$REGION" >/dev/null 2>&1; then
  echo
  echo "No Cloud Run service named \"$SERVICE\" in $REGION. Services in this project:"
  gcloud run services list --format='table(metadata.name,region,status.url)' || true
  echo
  if [ "${ASSUME_YES:-}" != "1" ]; then
    echo "If Kadr is in that list under another name or region, stop and re-run with"
    echo "  SERVICE=<name> ./deploy/cloud-run.sh $PROJECT_ID <region>"
    read -rp "Create a new service \"$SERVICE\" in $REGION? [y/N] " REPLY
    case "$REPLY" in
      y|Y|yes|YES) ;;
      *) echo "Nothing deployed."; exit 1 ;;
    esac
  fi
fi

# The Gemini key lives in Secret Manager, never in an env var or the image.
# Without it /health stays green (the client is built lazily) but every
# analysis and every Ask Kadr question fails.
if ! gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  read -rsp "Gemini API key (input hidden): " GEMINI_KEY
  echo
  if [ -z "$GEMINI_KEY" ]; then
    echo "A Gemini API key is required: Kadr can't analyze anything without it." >&2
    exit 1
  fi
  printf '%s' "$GEMINI_KEY" | gcloud secrets create "$SECRET" \
    --replication-policy=automatic --data-file=-
  unset GEMINI_KEY
fi

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
gcloud secrets add-iam-policy-binding "$SECRET" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role=roles/secretmanager.secretAccessor >/dev/null

# Why these flags:
#   --memory 2Gi           An upload is read into memory, written to a temp
#                          file (Cloud Run's /tmp is also memory), and decoded
#                          by ffmpeg, with the sampled frames held alongside.
#                          The 512 MB free Render instance ran out on large clips.
#   --cpu 1                ffmpeg decoding is the slow step; one full core is
#                          already about ten times the old free instance.
#   --concurrency 4        The analysis is CPU-bound and blocks the server while
#                          it runs, so keep few requests per instance and let
#                          Cloud Run add an instance instead of queueing.
#   --max-instances 3      A ceiling on cost. The backend keeps no state
#                          between requests, so extra instances are safe.
#   --min-instances 0      Scale to zero when idle, so it costs nothing then.
#                          The frontend waits out the cold start (waitForServer).
#   --timeout 300          An analysis is one long request.
# Cloud Run rejects request bodies over 32 MiB on HTTP/1, so a larger video
# fails before it reaches the app. Trim or compress big clips first.
gcloud run deploy "$SERVICE" \
  --source backend \
  --region "$REGION" \
  --allow-unauthenticated \
  --execution-environment gen2 \
  --cpu 1 \
  --memory 2Gi \
  --concurrency 4 \
  --min-instances 0 \
  --max-instances 3 \
  --timeout 300 \
  --set-secrets "GEMINI_API_KEY=${SECRET}:latest" \
  --quiet

# The deploy is done at this point. A long build can outlive Cloud Shell's
# sign-in, so don't let a failed lookup or health check read as a failed deploy.
URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)' 2>/dev/null || true)"
echo
if [ -z "$URL" ]; then
  echo "Deployed. Use the \"Service URL\" printed above (the lookup here failed, often"
  echo "because Cloud Shell's sign-in expired during the build; that doesn't affect the deploy)."
  URL="<Service URL>"
else
  echo "Deployed: $URL"
  echo "Health check (the first request after a deploy can take a few seconds):"
  curl -fsS --max-time 60 "$URL/health" && echo || echo "Health check didn't answer yet; open $URL/health in a browser."
fi

cat <<NEXT

Cloud Run gives a service two URLs (the "Service URL" above and this one);
both reach the same revision. If the frontend already points at either, there
is nothing to change. Otherwise: in Vercel, set VITE_API_URL=$URL for the Kadr
frontend project, then redeploy it. The value is baked in at build time, so
saving it is not enough.
NEXT
