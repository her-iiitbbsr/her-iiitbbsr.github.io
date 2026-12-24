/* ==========================================================================
   HER Club · Central Backend Configuration (js/api-config.js)
   PASTE YOUR RENDER BACKEND URL IN ONE PLACE BELOW.
   Example: API_BASE_URL: 'https://her-test.onrender.com'
   ========================================================================== */
(function (global) {
  'use strict';

  global.HER_CONFIG = {
    // 1. Paste your Render backend link here (no trailing slash needed):
    API_BASE_URL: 'https://her-test.onrender.com',

    // 2. Google OAuth Web Client ID for live Google Sign-In (/api/auth/login):
    GOOGLE_CLIENT_ID: '171857551592-kn0l666klpumr7kp7sipekvlrs209aqb.apps.googleusercontent.com',

    // 3. Cloudinary Unsigned Upload (used ONLY when publishing a blog with a local cover image):
    CLOUDINARY_CLOUD_NAME: 'ml7zfpbh',
    CLOUDINARY_UPLOAD_PRESET: 'herclub_unsigned',
    CLOUDINARY_FOLDER: 'herclub_covers',
    MAX_COVER_UPLOAD_BYTES: 900 * 1024 // 900 KB max after compression
  };
})(typeof window !== 'undefined' ? window : globalThis);
