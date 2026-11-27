# Game Script Writer
- basic offline application with web UI that helps organize and create scripts for games
- it helps organize characters, timelines, places, routes etc.
- it has really basic user interface that is easy to use and is orchestred to be used by even someone that never  wrote such a thing like scripts or books
- when you are creating new project, you can choose whether you want to help with the begining of the idea by filling basic things in to form that will just ask you about thinks that stands generally at the beginning of every story such as main idea, probably some characters, main place etc.
- the app is created rather to writing and organizing small inde games not a the biggest projects because of better user and begginer approach and better begginer understanding
- every project is saved mainly as JSON project file and next to the file there are resources like textures, illustrations or even some videos as cut scenes
- there is all a basic method where you can create an interactive editable chart as a mind map for better understanding the connections between object
- there is also a tab where you can organize your informations, ideas and notes that you are thinking about


## Running

Requires Node.js 22+.

```
npm install
npm run dev        # server on 127.0.0.1:5170 + UI on http://127.0.0.1:5173
```

Or as a single process: `npm run build` once, then `npm start` and open http://127.0.0.1:5170.

Projects are stored in `Documents/GameScripts/<project-id>/` (`project.json`, `project.json.bak`, `assets/`).
Set `GSW_PROJECTS_DIR` to use another folder, `GSW_PORT` to change the server port.

Other commands: `npm run typecheck`, `npm test`.
