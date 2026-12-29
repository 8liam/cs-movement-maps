# cs-movement-maps

Maps and the best runs for [cs-movement-course](https://github.com/8liam/cs-movement-course): Counter-Strike movement maps that you play in the browser. Every site made with it shows the board of each map that is in here.

**What a place on a board means.** A workflow played the run again from its keys, and they lead to the finish in that time. That does not prove that a person pressed them. A program can write keys too.

## Send a run

You need a GitHub account.

1. Finish a map in the game. When the run is good enough for the board, a card says so.
2. Press Enter, or press "Submit best" in the menu. The form opens here, with the map and your run in it.
3. Send the form and change nothing in it. A long run does not fit into the address of the form. The game copies that one, and you paste it into the field "Run".

The answer comes in a few minutes, and the game shows the board about five minutes after that. If the run is turned away, the answer says why. Edit the issue or open a new one to try again.

- A map has one list, at the tick rate that the map has. KZ maps have two: Pro without teleports, and TP with them.
- You have one place in each list, for your fastest run. A faster one takes the place of the old one.
- A run needs the movement settings of the map. Any sensitivity that the game offers is fine, and so are fast flicks.
- A run has at most 65,000 characters. That is several minutes, and the game tells you when yours is longer.
- 20 of your runs can be stored in a day.
- Your GitHub name, the issue and the run are public, and stay in the history of this repository.

## Points

The [leaderboard](https://cs-movement.unsurf.sh/leaderboard) ranks players by points. You get them in every list that you are in: each map, and Pro and TP apart.

- A run gives 10 points, and a good place gives a bonus:

  | Place | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 to 20 | 21 to 50 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Bonus | 90 | 70 | 55 | 45 | 40 | 35 | 30 | 25 | 20 | 15 | 10 | 5 |

- The bonus is at most 30 for each player behind you in that list. If you are the only one there, you get the 10 points and no bonus. With one player behind you it is 40 in all, and from three on the first place gives all 100.
- A TP list gives half of that, rounded down.

Only open boards count. When a map gets a new version it starts with an empty board, and the points from the old one are gone. So your points can fall without a new run by anybody. They also fall when somebody passes you.

## Send a map

1. Make a map with [cs-movement-course](https://github.com/8liam/cs-movement-course). It needs a start and a finish, and you should have finished it yourself.
2. Put its file into a folder with your name on GitHub, in lower case: `maps/your-name/night-surf.json`. The name of the file has lower case letters, digits and hyphens. Somebody else may have a `night-surf` too, because the whole name of yours is `your-name/night-surf`.
3. Open a pull request with only that file in it. A check reads the map and says in its summary what is wrong. It takes only maps in your own folder. A person looks at it and merges it.

A few minutes after that the map has a board, and is version 1. Everybody can play it at [cs-movement.unsurf.sh/maps](https://cs-movement.unsurf.sh/maps).

### Update a map

Change the file and open a pull request with it, as before. The name of the map stays.

- If the map plays in another way now, even by one wall that moved one unit, it becomes the next version and starts with an empty board. Runs on the version before no longer count. The check says so, with the number of the version and of the runs.
- If only the title, the text of a sign or a colour changed, the version and the board stay.
- The old board and its runs stay as files in `boards/` and `runs/`, and take no more runs. A board that nobody had a run on is deleted.
- If you put an older version back, its board opens again with its runs. When nobody had a run on it, it counts as a new version.

By sending a map you agree that it is under the [MIT licence](LICENSE) like everything here.

## For the owner

### Set it up

1. The branch is `main`. If it is protected, the workflows have to be allowed to push to it, because they store the runs.
2. In Settings, Actions, General: allow the actions of GitHub, keep "Read repository contents" for the token, and ask for approval before workflows of new contributors run. The workflows ask for more where they need it.
3. No secret is needed.
4. Start the workflow "Boards" once by hand, or keep the files in `boards/` as they are.

### Merge a map

The check says whether the file is in the folder of whoever opened the pull request, can be read, has a clock, and is no copy. It does not say whether the map is good, or who made it. The scripts of the check come from `main`, and it can not write anything. The file that starts it, `.github/workflows/maps.yml`, comes from the pull request, so one that changes it can give itself a green mark. Look at the list of files first. Do not merge one that touches anything but `maps/` unless you read all of it.

The check looks at what `main` would be after the merge. The mark can be older than `main`. Merge one map, wait for "Boards", and start the check of the next one again.

### The list of the maps

"Boards" writes `maps.json`, with the name, title and mode of each map that has an open board. [cs-movement.unsurf.sh/maps](https://cs-movement.unsurf.sh/maps) reads it, so a merged map is there without a new version of that site. Do not change the file by hand.

### The pictures

"Pictures" runs after "Boards", and draws a JPEG of 1200 x 630 for each map that is new or changed. It is `pictures/<owner>/<name>-<8 characters>.jpg`, and `maps.json` has its path as `picture`. A map without one has no `picture`, and a site has to do without. When a picture changes its name changes, and the old one is deleted. `pictures.json` says from which text of a map each one was drawn. Do not change any of them by hand.

The first job opens the maps in a browser and can not write. The second one takes only files with the names that it expects, and only when they are a JPEG of the right size with nothing else in it. A map that can not be drawn has a warning in the log of "Draw the maps", and the next run tries again. Boards and runs do not wait for any of this.

To draw all of them again, for example because a new version of cs-movement-course draws them in another way, raise `PICTURE_STYLE` in `scripts/lib/config.ts`.

### The records

`records.json` is what [cs-movement.unsurf.sh/leaderboard](https://cs-movement.unsurf.sh/leaderboard) shows. For each map with an open board it has the best 10 runs of each list, at the tick rate of that map. After that come the 100 players with the most [points](#points), each with the 10 places that gave the most, and the 20 newest runs. All runs count for the points, not only those in the file. The numbers of the rule are in `scripts/lib/config.ts`. It is made from the files in `runs/`, each time a run is stored and each time "Boards" runs. Do not change it by hand.

A map that has a file that can not be read is left out. If the records can not be written, the run is stored anyway, and "Boards" makes them again.

### Give a folder another name

Somebody who changes their name on GitHub needs another folder. Rename it in `maps/` by hand, in lower case, and push. The boards and runs stay, because they go by the hash of a map. "Boards" writes the new name into them, the closed ones too. Leave the old file in `owners/`. It has the number of the account in it, and keeps a stranger who takes the old name away from here. Delete it only to give the name to its new holder, and only after "Boards" ran with the renamed folder.

### Update the game

The version of cs-movement-course is in `.github/actions/course/action.yml` and nowhere else. It is a commit of that repository.

A newer version can have other physics or rules, and then no old run would go the same way. So:

1. Change the version there, in a pull request of your own, and merge it. The check for maps says no to it, because it is no map.
2. The workflow "Boards" runs by itself. Each map whose hash is another now becomes the next version, with an empty board. An old board with runs stays in `boards/` with `"isOpen": false`, and its runs stay in `runs/`. An old board without any is deleted.
3. Update the sites that people play on, cs-movement.unsurf.sh too. Until then they show the old boards, and a run from them is turned away.

To go back, put the old version in again. The old boards open again, with their runs, and those that were deleted are made anew.

### Take a run away

With the package linked as [below](#work-on-the-scripts), give the path of its file:

```sh
node scripts/take-away.ts runs/<hash>/128/42.json
```

That deletes the file, makes the lists of the board again, and keeps the print of the run in `removed.json`, so that nobody can send the same one again. Look at the changes, commit all of them and push. Then start the workflow "Boards" by hand, which takes the run out of `records.json` too. Without that it happens once a day.

### When something is stuck

- An issue that got the answer "The check did not come to an end" is still open. Look at its workflow and start it again from there. That is safe: a run that was stored already stays as it is.
- An issue without any answer: the second job did not start or could not reach GitHub, or more than 100 runs were waiting to be stored and GitHub dropped it. Do the same.
- A map without a board: the workflow "Boards" looks for those once a day. Start it by hand when that is too slow.
- The workflow "Boards" failed: it did everything it could, and the end of its log says what is left. That can be a file in the wrong place, a map that can not be read, or a board that two people have a claim to.
- Many issues from one person: block the account, or limit who may open issues in Settings, Moderation options.

### Work on the scripts

The scripts are in `scripts/`. What they decide with is in `cs-movement-course/board`, and [its docs](https://github.com/8liam/cs-movement-course/blob/main/docs/leaderboard.md) say what is kept out and what is not. To run them here, with a built copy of cs-movement-course beside this folder:

```sh
mkdir -p node_modules
ln -s ../../cs-movement-course node_modules/cs-movement-course
npm test
node scripts/sync-boards.ts --here
```

## Licence

[MIT](LICENSE)
