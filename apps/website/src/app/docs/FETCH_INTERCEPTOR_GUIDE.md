# 🎯 Fetch Interceptor - Professional Abort Handling

## Overview

This app uses a **professional fetch interceptor system** similar to Axios interceptors to properly handle AbortError and other fetch-related errors. This is the CORRECT way to handle aborts in a production application.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│         Application Code (Components, APIs)         │
└────────────────────┬────────────────────────────────┘
                     │ fetch(url, { signal })
                     ↓
┌─────────────────────────────────────────────────────┐
│          Fetch Interceptor Manager                  │
│  1. Request Interceptors (modify request)           │
│  2. Execute Original Fetch                          │
│  3. Response Interceptors (modify response)         │
│  4. Error Interceptors (handle errors)              │
└────────────────────┬────────────────────────────────┘
                     │
                     ↓
              ┌──────────────┐
              │ AbortError?  │
              └──────┬───────┘
                     │
        ┌────────────┴────────────┐
        │ YES                     │ NO
        ↓                         ↓
  Return 499 Response      Handle Normally
  (No console error!)      (Log if needed)
```

## How It Works

### 1. Interceptor System (`/utils/fetchInterceptor.ts`)

The `FetchInterceptorManager` class wraps `window.fetch` and provides:

- **Request Interceptors**: Run before the request (logging, auth headers, etc.)
- **Response Interceptors**: Run on successful responses (data transformation, etc.)
- **Error Interceptors**: Run on errors (abort handling, retry logic, etc.)

### 2. AbortError Handling Strategy

When a fetch request is aborted:

```typescript
// Old behavior (without interceptor):
fetch(url, { signal })
  .then(...)
  .catch(error => {
    // ❌ AbortError logged to console before this runs!
    console.error(error); // Browser already logged it
  });

// New behavior (with interceptor):
fetch(url, { signal })
  // Interceptor catches AbortError IMMEDIATELY
  // Returns fake Response(status: 499) instead of throwing
  .then(response => {
    // ✅ No error logged! Just check response.status
    if (response.status === 499) {
      // Request was aborted, handle gracefully
    }
  });
```

### 3. Multi-Layer Defense

#### Layer 1: Fetch Wrapper (Primary)
- Catches AbortError in the catch block
- Returns fake 499 response immediately
- Prevents error from propagating

#### Layer 2: Console Override (Backup)
- Filters `console.error()` and `console.warn()`
- Removes AbortError messages before they appear
- Acts as safety net if Layer 1 fails

#### Layer 3: Event Listeners (Final Catch)
- `unhandledrejection` event listener
- `error` event listener  
- Prevents browser's default error reporting

## Usage

### Basic Usage (Automatic)

All fetch calls automatically use the interceptor:

```typescript
// In any component or API file
const response = await fetch('/api/data', {
  signal: abortController.signal
});

// If aborted, response.status === 499
if (response.status === 499) {
  // Request was aborted during navigation
  return;
}

const data = await response.json();
```

### Using the Helper Function

For more explicit handling:

```typescript
import { apiFetch } from '@/utils/fetchInterceptor';

const result = await apiFetch('/api/data', {
  signal: abortController.signal
});

if (result.aborted) {
  // Request was aborted
  return;
}

if (result.error) {
  // Other error occurred
  toast.error(result.error);
  return;
}

// Use result.data
console.log(result.data);
```

### React Hook Pattern

```typescript
import { useEffect, useState } from 'react';
import { apiFetch, createAbortController } from '@/utils/fetchInterceptor';

function MyComponent() {
  const [data, setData] = useState(null);

  useEffect(() => {
    const controller = createAbortController();

    const loadData = async () => {
      const result = await apiFetch('/api/data', {
        signal: controller.signal
      });

      // If aborted or error, exit early
      if (result.aborted || result.error) return;

      setData(result.data);
    };

    loadData();

    // Cleanup: abort on unmount
    return () => controller.abort();
  }, []);

  return <div>{data}</div>;
}
```

## Custom Interceptors

You can add your own interceptors:

```typescript
import { fetchInterceptor } from '@/utils/fetchInterceptor';

// Add authentication header
fetchInterceptor.use({
  request: (url, options) => {
    const token = localStorage.getItem('token');
    return {
      url,
      options: {
        ...options,
        headers: {
          ...options?.headers,
          'Authorization': `Bearer ${token}`
        }
      }
    };
  }
});

// Log response times
fetchInterceptor.use({
  request: (url, options) => {
    (options as any)._startTime = Date.now();
    return { url, options };
  },
  response: (response) => {
    const duration = Date.now() - (response as any)._startTime;
    console.log(`Request took ${duration}ms`);
    return response;
  }
});

// Auto-retry on network error
fetchInterceptor.use({
  error: async (error) => {
    if (error.message.includes('Failed to fetch')) {
      console.log('Retrying request...');
      // Return null to retry (implement retry logic)
    }
    return error;
  }
});
```

## Benefits Over Nuclear Option

| Aspect | Nuclear Option (Disable Abort) | Interceptor Pattern |
|--------|-------------------------------|---------------------|
| **Correctness** | ❌ Requests not actually cancelled | ✅ Proper abort handling |
| **Network Usage** | ❌ Wastes bandwidth | ✅ Cancels properly |
| **Control** | ❌ No control over behavior | ✅ Full control via interceptors |
| **Testing** | ❌ Can't test abort logic | ✅ Can test properly |
| **Best Practice** | ❌ Anti-pattern | ✅ Industry standard |
| **Maintainability** | ❌ Confusing for future devs | ✅ Clear and documented |

## Comparison to Axios

If you're familiar with Axios interceptors:

```typescript
// Axios
axios.interceptors.request.use(config => config);
axios.interceptors.response.use(response => response);

// Our Interceptor (similar API)
fetchInterceptor.use({
  request: (url, options) => ({ url, options }),
  response: (response) => response,
  error: (error) => error
});
```

## Files

- `/utils/fetchInterceptor.ts` - Main interceptor implementation
- `/src/app-entry.tsx` - Initialization before React renders
- `/utils/api/jobsAPI.ts` - Example usage in API layer
- `/components/CareersPage.tsx` - Example usage in components

## Testing

To verify it's working:

1. Navigate to Careers page
2. Quickly navigate away before jobs load
3. Check console - should see:
   - ✅ `⚠️ Request aborted (this is normal during navigation)`
   - ❌ No `AbortError: The operation was aborted.`

## Summary

✅ **Professional solution** using fetch interceptors  
✅ **Proper abort handling** - requests actually cancelled  
✅ **Clean console** - no AbortError messages  
✅ **Extensible** - add custom interceptors easily  
✅ **Best practices** - follows industry standards  
✅ **TypeScript** - fully typed for safety  

This is the **correct way** to handle fetch aborts in a modern web application!
