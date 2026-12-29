# Contributing

- **Send a run**: finish a map in the game and press Enter. [More](README.md#send-a-run).
- **Send a map**: a pull request with one file, `maps/your-name/my-map.json`. [More](README.md#send-a-map).
- **Something is wrong with a map, a run or a board**: [open an issue at cs-movement-course](https://github.com/8liam/cs-movement-course/issues/new/choose). Issues here are only for runs.
- **A hole in the security**: [report it in private](https://github.com/8liam/cs-movement-course/security/advisories/new).

If it is your first pull request here, the check waits until the owner starts it. The owner looks at each map before merging it.

## Change the scripts

[Work on the scripts](README.md#work-on-the-scripts) says how to run them. Open an issue at [cs-movement-course](https://github.com/8liam/cs-movement-course/issues) first. The check "Maps" says no to a pull request that changes anything but your own maps. That is meant, and the owner merges such a one by hand.

These scripts read text from strangers, so:

- No text of an issue or a pull request goes into a shell command or into a workflow file.
- The job that reads a run or a map may write nothing.
- Never change `boards/`, `runs/`, `people/`, `owners/`, `maps.json` or `records.json` by hand. The workflows write them.
