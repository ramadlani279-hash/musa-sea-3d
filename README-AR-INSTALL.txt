MUSA SEA 3D - MARKERLESS WEBXR AR PATCH

INSTALL:
1. Make a backup copy of your current musa-sea-3d project folder.
2. Extract this ZIP directly INSIDE the existing musa-sea-3d folder.
   The ZIP contains src/... and index.html; allow files to be overwritten.
3. In the project terminal, run:
     npm run build
4. For AR testing, deploy/open the app through HTTPS on a compatible Android phone
   using Google Chrome. A LAN address such as http://192.168.x.x is not a secure
   context for WebXR AR.
5. On the phone, open the site, allow AR/camera access, tap MODE AR, slowly point
   the phone at the floor until the gold ring appears, tap TEMPATKAN LAUT MERAH,
   then tap MULAI CERITA.

NOTES:
- Existing desktop 3D cinematic mode and free 3D exploration are preserved.
- AR uses WebXR immersive-ar + hit-test + local-floor; no printed marker is needed.
- The AR scene is presented as a scaled diorama. Large terrain and sky dome are
  hidden in AR so the main sea-crossing scene fits more practically in a room.
- AR requires a device/browser with WebXR immersive-ar support and ARCore support.
- This patch has passed JavaScript syntax checks. A full production build and
  on-device AR test must still be run in the user's project/device.
