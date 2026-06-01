# Backend credentials (local only)

Drop **server-side** secret files here. Nothing in this folder is committed to git except this README.

## Google Vision (prescription OCR)

1. Download your service account JSON from Google Cloud Console (IAM → Service Accounts → Keys → JSON).
2. Save it here as:

   `google-vision.json`

3. In **`backend/.env.development`** (or shell when starting the backend), set:

   ```env
   PRESCRIPTION_OCR_PROVIDER=google_vision
   GOOGLE_APPLICATION_CREDENTIALS=./credentials/google-vision.json
   PRESCRIPTION_OCR_LOCALE=fr
   ```

   Paths are relative to the `backend/` directory when you run `deno task start-app` or `deno task start-dev`.

4. Restart the backend and upload a prescription photo to test OCR.

### Security

- **Do not** commit `google-vision.json` or any `*.json` key file.
- **Do not** expose OCR credentials or call Vision from the frontend — only the Mediloop backend calls Google Vision.
- Prefer this service account JSON over `GOOGLE_VISION_API_KEY` in production.
- Optional: set `GOOGLE_SERVICE_ACCOUNT_JSON` inline instead of a file path (useful in CI; keep out of git).

### Google Cloud checklist

- Cloud Vision API enabled
- Billing enabled on the project
- Service account key downloaded (role can be tightened after first successful test)
