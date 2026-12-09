# Turning on "Sign in with Google" for Formula Corsaro

This is a one-time setup and takes about 10 minutes. It uses Firebase, Google's free service for logins and small
databases. It costs nothing on the free plan and you don't need a card.

Once it's done, anyone who opens your GitHub Pages site sees a **Sign in with Google** button on the home screen.
Their careers, settings and profile save to their Google account about every 30 seconds and again when they close the
tab. In a private window or on another computer, they just sign in again and their progress comes back.

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click **Create a project** (or **Add project**) and call it `apexion`. You can turn Google Analytics off.

## 2. Turn on Google sign-in
1. In the left menu: **Build → Authentication → Get started**.
2. Under **Sign-in method**, pick **Google**, switch it on, choose your email as the support email and click **Save**.
3. Go to **Authentication → Settings → Authorized domains → Add domain** and add your GitHub Pages address without
   `https://`, for example `yourname.github.io`.

## 3. Create the database
1. Go to **Build → Firestore Database → Create database**.
2. Pick a location (`australia-southeast1` is Sydney), then **Start in production mode**.
3. Open the **Rules** tab, replace everything with the rules below and click **Publish**. These rules mean each player
   can only read and write their own save, and only you can read bug reports and see who's online. Put your own Google email where it
   says `YOUR-EMAIL@gmail.com`:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /saves/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
      match /parts/{part} {
        allow read, write: if request.auth != null && request.auth.uid == uid;
      }
    }
    // bug reports: anyone playing can send one; only the owner's Google account can read, tidy or delete them
    match /bugs/{bug} {
      allow create: if request.resource.data.keys().hasOnly(['text', 'before', 'sev', 'name', 'ctx', 'errs', 'shot', 'at', 'status'])
        && request.resource.data.text is string && request.resource.data.text.size() > 0 && request.resource.data.text.size() <= 3000
        && request.resource.data.get('shot', '').size() < 700000
        && request.resource.data.status == 'new';
      allow read, update, delete: if request.auth != null && request.auth.token.email == 'YOUR-EMAIL@gmail.com';
    }
    // who's playing right now: every player checks in about once a minute; only the owner can see the list
    match /online/{id} {
      allow create, update: if request.resource.data.keys().hasOnly(['name', 'signed', 'doing', 'at', 'since', 'v'])
        && request.resource.data.name is string && request.resource.data.name.size() <= 60
        && request.resource.data.doing is string && request.resource.data.doing.size() <= 80
        && request.resource.data.at == request.time
        && (id.matches('^g_[a-z0-9]{16}$') || (request.auth != null && request.auth.uid == id));
      allow delete: if request.auth != null && (request.auth.uid == id || request.auth.token.email == 'YOUR-EMAIL@gmail.com');
      allow read: if request.auth != null && request.auth.token.email == 'YOUR-EMAIL@gmail.com';
    }
    // online leaderboards: anyone can look, each player writes only their own best lap per track
    match /boards/{track}/laps/{uid} {
      allow read: if true;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['name', 't', 'car', 'mode', 'v', 'at'])
        && request.resource.data.t is number && request.resource.data.t > 20 && request.resource.data.t < 600
        && request.resource.data.name is string && request.resource.data.name.size() <= 40
        && request.resource.data.at == request.time;
      allow delete: if request.auth != null && (request.auth.uid == uid || request.auth.token.email == 'YOUR-EMAIL@gmail.com');
    }
  }
}
```

## 4. Connect the game
1. Click the gear icon next to **Project Overview**, open **Project settings**, then under **Your apps** click the web
   icon `</>`. Name it `Formula Corsaro` and leave Firebase Hosting unticked.
2. Firebase shows a `firebaseConfig = { ... }` block. Copy it.
3. Open `firebase-config.js` from this folder and replace `null` with that block, so it looks like this:

```js
window.GP_FIREBASE = {
  apiKey: "AIza...",
  authDomain: "apexion-xxxx.firebaseapp.com",
  projectId: "apexion-xxxx",
  storageBucket: "apexion-xxxx.appspot.com",
  messagingSenderId: "...",
  appId: "..."
};
```

4. Upload the changed `firebase-config.js` to your GitHub repo, the same way you uploaded the rest. Give GitHub Pages a
   minute to update, then refresh the site.

These values aren't passwords. Google designs them to sit in a website's code, and the rules from step 3 are what keep
each player's save private.

## Good to know
- As the project owner, you'll see each player's Google email in **Authentication → Users**.
- The free plan allows tens of thousands of saves a day, which is far more than a group of friends will use.
- If the button says "Sign-in isn't set up for this web address yet", step 2.3 is missing your site's address.
- The **Download save / Load save** buttons still work as a backup.
