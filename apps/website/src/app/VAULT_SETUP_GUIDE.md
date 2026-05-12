# HashiCorp Vault Integration Guide for Mediloop

## Important Security Note

**The Supabase Anon Key is SAFE to expose in frontend code.**

### Why the Anon Key is Client-Side Safe:
1. **Designed for Public Use**: The anon key is specifically designed to be used in client-side code
2. **Row-Level Security (RLS)**: Database security is enforced through Supabase's Row Level Security policies, not the anon key
3. **Limited Permissions**: The anon key has restricted permissions - it cannot bypass RLS policies
4. **Industry Standard**: All major BaaS platforms (Firebase, Supabase, etc.) use public client keys

### What MUST Be Protected:
- ❌ **SUPABASE_SERVICE_ROLE_KEY** - This bypasses RLS and should NEVER be in frontend code
- ✅ **SUPABASE_ANON_KEY** - Safe for frontend use
- ✅ **SUPABASE_URL** - Safe for frontend use

---

## Current Architecture (Secure)

Your current setup is already secure:

```
Frontend (Browser)
├─ SUPABASE_URL ✅ (from /utils/supabase/info.tsx)
└─ SUPABASE_ANON_KEY ✅ (from /utils/supabase/info.tsx)

Backend (Edge Functions)
├─ SUPABASE_URL ✅ (environment variable)
├─ SUPABASE_ANON_KEY ✅ (environment variable)
└─ SUPABASE_SERVICE_ROLE_KEY 🔒 (environment variable - PROTECTED)
```

---

## If You Still Want to Use HashiCorp Vault

If your organization requires all secrets in Vault for compliance or policy reasons, here's how to set it up:

### Option 1: Backend-Only Vault Integration (Recommended)

**Rationale**: Frontend apps cannot securely access Vault. Only use Vault for backend secrets.

#### Step 1: Store Secrets in Vault

```bash
# Install Vault CLI
brew install hashicorp/tap/vault  # macOS
# or
apt-get install vault  # Linux

# Login to your Vault instance
vault login

# Store the SERVICE ROLE KEY in Vault (this is what needs protection)
vault kv put secret/mediloop/supabase \
  service_role_key="YOUR_SUPABASE_SERVICE_ROLE_KEY" \
  url="YOUR_SUPABASE_URL" \
  anon_key="YOUR_SUPABASE_ANON_KEY"
```

#### Step 2: Update Backend to Fetch from Vault

Create `/supabase/functions/server/vault.ts`:

```typescript
import process from "node:process";

interface VaultConfig {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

let cachedConfig: VaultConfig | null = null;

export async function getVaultSecrets(): Promise<VaultConfig> {
  // Return cached config if available
  if (cachedConfig) {
    return cachedConfig;
  }

  const vaultAddr = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN;

  if (!vaultAddr || !vaultToken) {
    throw new Error('VAULT_ADDR and VAULT_TOKEN environment variables must be set');
  }

  try {
    const response = await fetch(`${vaultAddr}/v1/secret/data/mediloop/supabase`, {
      headers: {
        'X-Vault-Token': vaultToken
      }
    });

    if (!response.ok) {
      throw new Error(`Vault request failed: ${response.statusText}`);
    }

    const data = await response.json();
    
    cachedConfig = {
      SUPABASE_URL: data.data.data.url,
      SUPABASE_ANON_KEY: data.data.data.anon_key,
      SUPABASE_SERVICE_ROLE_KEY: data.data.data.service_role_key
    };

    return cachedConfig;
  } catch (error) {
    console.error('Failed to fetch secrets from Vault:', error);
    throw error;
  }
}
```

#### Step 3: Update Server Code to Use Vault

Update `/supabase/functions/server/index.tsx`:

```typescript
import { getVaultSecrets } from './vault.ts';

// At server startup
const config = await getVaultSecrets();

// Use config instead of process.env
const supabase = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SERVICE_ROLE_KEY
);
```

#### Step 4: Set Vault Environment Variables

You need to set these on your deployment platform:

```bash
VAULT_ADDR=https://your-vault-instance.com
VAULT_TOKEN=your-vault-token
```

**For Supabase Edge Functions:**

1. Go to Supabase Dashboard
2. Navigate to Edge Functions > Settings
3. Add secrets:
   ```
   VAULT_ADDR=https://your-vault-instance.com
   VAULT_TOKEN=your-vault-token
   ```

---

### Option 2: Dynamic Frontend Configuration (Complex, Not Recommended)

If you absolutely must avoid hardcoding the anon key in frontend:

#### Create a Public Configuration Endpoint

```typescript
// /supabase/functions/server/config.ts
import { Hono } from 'npm:hono';

const config = new Hono();

config.get('/public-config', async (c) => {
  // Return only public-safe values
  return c.json({
    supabaseUrl: Deno.env.get('SUPABASE_URL'),
    supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  });
});

export default config;
```

#### Update Frontend to Fetch Config

Replace `/utils/supabase/info.tsx`:

```typescript
let cachedConfig: { projectId: string; publicAnonKey: string } | null = null;

export async function getSupabaseConfig() {
  if (cachedConfig) {
    return cachedConfig;
  }

  try {
    const response = await fetch(
      'https://YOUR_PROJECT.supabase.co/functions/v1/make-server-0d065801/public-config'
    );
    
    const data = await response.json();
    
    // Extract projectId from URL
    const url = new URL(data.supabaseUrl);
    const projectId = url.hostname.split('.')[0];
    
    cachedConfig = {
      projectId,
      publicAnonKey: data.supabaseAnonKey
    };
    
    return cachedConfig;
  } catch (error) {
    console.error('Failed to fetch config:', error);
    throw error;
  }
}

// For synchronous access (not recommended)
export const projectId = 'YOUR_PROJECT_ID';
export const publicAnonKey = 'YOUR_ANON_KEY';
```

**Problems with this approach:**
- ❌ Adds latency to app startup
- ❌ Creates dependency on backend for frontend config
- ❌ Doesn't actually improve security (anon key is still sent over network)
- ❌ Adds unnecessary complexity

---

## Recommended Approach

**Keep your current setup!** It's already secure:

1. ✅ Anon key and URL in frontend code (safe by design)
2. ✅ Service role key in Supabase environment variables (protected)
3. ✅ Service role key never exposed to frontend

### If Compliance Requires Vault:

**Use Option 1**: Store SERVICE_ROLE_KEY in Vault, accessed only by backend.

Keep anon key in frontend code as it's designed to be public.

---

## Migration Steps (if using Vault for backend)

### 1. Set up Vault

```bash
# Start Vault (development)
vault server -dev

# Set Vault address
export VAULT_ADDR='http://127.0.0.1:8200'

# Login
vault login
```

### 2. Store Secrets

```bash
vault kv put secret/mediloop/supabase \
  service_role_key="$(cat .env | grep SUPABASE_SERVICE_ROLE_KEY | cut -d '=' -f2)" \
  url="$(cat .env | grep SUPABASE_URL | cut -d '=' -f2)" \
  anon_key="$(cat .env | grep SUPABASE_ANON_KEY | cut -d '=' -f2)"
```

### 3. Verify Storage

```bash
vault kv get secret/mediloop/supabase
```

### 4. Update Deployment

1. Remove `SUPABASE_SERVICE_ROLE_KEY` from Supabase environment variables
2. Add `VAULT_ADDR` and `VAULT_TOKEN`
3. Deploy updated backend code

---

## Production Vault Setup

### Using Vault with Kubernetes (if applicable)

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: supabase-functions
  annotations:
    vault.hashicorp.com/agent-inject: "true"
    vault.hashicorp.com/role: "mediloop"
    vault.hashicorp.com/agent-inject-secret-supabase: "secret/data/mediloop/supabase"
spec:
  containers:
  - name: app
    image: supabase/edge-runtime
    env:
    - name: VAULT_ADDR
      value: "https://vault.yourcompany.com"
```

### Using Vault with Docker

```dockerfile
# Dockerfile
FROM supabase/edge-runtime

# Install Vault CLI
RUN apk add --no-cache vault

# Copy vault retrieval script
COPY scripts/get-vault-secrets.sh /app/

# Set entrypoint to fetch secrets first
ENTRYPOINT ["/app/get-vault-secrets.sh"]
```

---

## Summary

### For Frontend: ✅ Current Setup is Secure
- Anon key is SAFE in code
- No Vault needed

### For Backend: 🔐 Optional Vault Integration
- Store SERVICE_ROLE_KEY in Vault
- Fetch at runtime
- Cache in memory

### Security Checklist:
- ✅ Service role key never in frontend
- ✅ Service role key in environment variables or Vault
- ✅ Anon key can be in frontend (by design)
- ✅ RLS policies properly configured
- ✅ HTTPS for all communications

---

## Questions?

The current implementation is secure and follows industry best practices. HashiCorp Vault would only add value if:

1. Your organization mandates centralized secret management
2. You need secret rotation automation
3. You have compliance requirements for audit trails

Otherwise, keeping the anon key in code and service key in environment variables is the recommended approach!
