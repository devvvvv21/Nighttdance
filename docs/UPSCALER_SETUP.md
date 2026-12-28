# Zero-Cost AI Image Upscaler Setup

The virtual phone's **Enhance** app uses a 100% free, zero-cost hybrid architecture:

1. **Primary Cloud Engine (Supabase Edge Function → Hugging Face ZeroGPU Space)**
   - Runs Real-ESRGAN (`2×–4×`) with optional **GFPGAN** or **CodeFormer** face restoration on a free Hugging Face ZeroGPU Gradio Space.
   - Deployed from [`supabase/functions/upscale-image/index.ts`](../supabase/functions/upscale-image/index.ts).
2. **Automatic Client-Side Backup (UpscalerJS · ESRGAN Slim)**
   - Bundled locally under `public/models/esrgan-slim/` and executed entirely inside the browser via TensorFlow.js (WebGL with CPU fallback).
   - If the cloud backend is unconfigured, sleeping, busy, rate-limited, or times out, Enhance automatically switches to the on-device AI engine with **zero errors and full offline support**.

## 1. Deploy the Free Supabase Edge Function

```bash
# Install Supabase CLI (once)
npm install -g supabase

# Link your free-tier Supabase project
supabase login
supabase link --project-ref <your-project-ref>

# (Optional) Add a free Hugging Face token for better ZeroGPU quotas
supabase secrets set HF_TOKEN=hf_xxxxxxxxxxxxxxxxxxxx

# (Optional) Override the default Real-ESRGAN / GFPGAN / CodeFormer Space(s)
# Accepts comma-separated owner/space IDs or full https://*.hf.space URLs
supabase secrets set HF_UPSCALE_SPACES="owner/my-realesrgan-space"

# (Optional) Tune per-request timeout in ms (default: 22000)
supabase secrets set UPSTREAM_TIMEOUT_MS=22000

# Deploy the Edge Function
supabase functions deploy upscale-image --no-verify-jwt
```

## 2. Connect the Frontend (Optional)

You can connect your deployed Edge Function in either of two ways:

- **Environment variable** (recommended for production builds — see `.env.example`):
  ```bash
  VITE_SUPABASE_UPSCALE_URL=https://<your-project-ref>.supabase.co/functions/v1/upscale-image
  # Optional if verify_jwt is enabled on your function
  VITE_SUPABASE_ANON_KEY=<your-anon-key>
  ```
- **In-app Settings drawer** inside the virtual phone's **Enhance** app (tap the gear icon → paste the Edge Function URL). It is stored in `localStorage` for instant testing without rebuilding.

If neither is set, **Enhance** immediately falls back to the offline **UpscalerJS (ESRGAN Slim)** engine so the app works at \$0 cost out of the box.
