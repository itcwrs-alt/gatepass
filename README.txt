Indian Railway Workshop Gate Pass Cloud App

This is the cloud-based version of the gate pass software.

What it does:
1. Opens from any mobile or computer using an internet link.
2. Prints A5 landscape gate passes.
3. Saves recent gate passes on the server.
4. Uses a normal cloud web server setup.
5. Protects the app with a login page.

Login:
- Username: admin
- Password: admin123

Files:
- server.js runs the web app.
- package.json tells the cloud host how to start it.
- public/index.html is the gate pass screen.
- data/passes.json stores saved passes when the host keeps app files.

How to run locally if Node.js is installed:
1. Open this folder in Command Prompt.
2. Run: npm start
3. Open: http://localhost:8080

How to put it online:
1. Upload this folder to a hosting service that supports Node.js web apps.
2. Use this start command: npm start
3. Use this health check path if asked: /health
4. Open the public web link from mobile.

Important:
- If the cloud service deletes files after restart, saved passes may disappear.
- For permanent records, connect the app to a cloud database.
- Change the default password before real public use.
