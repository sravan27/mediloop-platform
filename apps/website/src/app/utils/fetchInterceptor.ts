/**
 * Check if an error is an AbortError
 */
function isAbortError(error: any): boolean {
  if (!error) return false;
  const str = String(error);
  return (
    error?.name === 'AbortError' ||
    str.includes('AbortError') ||
    str.includes('aborted') ||
    str.includes('operation was aborted') ||
    str.includes('The operation was aborted')
  );
}

/**
 * Initialize proper abort handling with interceptors
 */
export function initFetchInterceptor() {
  // CRITICAL: Override console methods to suppress AbortError BEFORE interceptors run
  const originalConsoleError = console.error;
  const originalConsoleWarn = console.warn;
  
  console.error = function(...args: any[]) {
    // Filter out AbortError messages
    const hasAbortError = args.some(arg => 
      arg && (
        arg.name === 'AbortError' ||
        String(arg).includes('AbortError') ||
        String(arg).includes('The operation was aborted') ||
        String(arg).includes('operation was aborted')
      )
    );
    
    if (!hasAbortError) {
      originalConsoleError.apply(console, args);
    }
  };
  
  console.warn = function(...args: any[]) {
    const hasAbortError = args.some(arg => 
      arg && (
        arg.name === 'AbortError' ||
        String(arg).includes('AbortError') ||
        String(arg).includes('The operation was aborted')
      )
    );
    
    if (!hasAbortError) {
      originalConsoleWarn.apply(console, args);
    }
  };
  
  // Handle unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    if (isAbortError(event.reason)) {
      event.preventDefault();
    }
  });
  
  // Handle global errors
  window.addEventListener('error', (event) => {
    if (isAbortError(event.error) || isAbortError(event.message)) {
      event.preventDefault();
    }
  });

  // Interceptor 1: Log all requests (for debugging)
  fetchInterceptor.use({
    request: (url, options) => {
      if (process.env.NODE_ENV === 'development') {
        console.log(`🌐 Fetch: ${url}`);
      }
      return { url, options };
    },
  });

  // Interceptor 2: Handle AbortError properly
  fetchInterceptor.use({
    error: (error) => {
      if (isAbortError(error)) {
        // Log a friendly message instead of the error
        if (process.env.NODE_ENV === 'development') {
          console.log('⚠️ Request aborted (this is normal during navigation)');
        }
        // Return null to signal the error was handled
        return null;
      }
      // Let other errors pass through
      return error;
    },
  });

  // Interceptor 3: Handle network errors gracefully
  fetchInterceptor.use({
    error: (error) => {
      if (error?.message?.includes('Failed to fetch')) {
        console.error('❌ Network error - check your connection');
      }
      return error;
    },
  });

  console.log('✅ Fetch interceptor initialized - proper abort handling active');
}