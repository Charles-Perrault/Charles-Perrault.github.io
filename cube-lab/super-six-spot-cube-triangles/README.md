# Super Six Spot Cube Triangles

David Pitcher’s Super Six Spot Cube Triangles ([designer overview](https://www.pitcherpuzzles.com/contour-cut-fun), TwistyPuzzles museum item 7013), from the corresponding pCubes Vertex Turning archive entry. It uses the Six Spot mechanism but requires correctly oriented two-tone spots, unlike the plain puzzle. An independently generated convex surface has six raised axial points, with four triangular facets around each point. Four diagonals cut the shape at opposed distances; excluding the four vertex bodies and core leaves six marked spot solids and twelve unmarked supports. The eight outer caps turn 120° in either direction. The middle slabs do not turn.

The solver reads present piece poses, not a scramble sequence. It constructs the exact action on the 24 marked facets and uses a stabilizer chain to sift the imported permutation. Any reachable pose permutation induces an element of that group, so a word exists. The solver does not enumerate complete states or impose a depth or time limit. It legally replays each returned turn and verifies both shades of all six marked spots. Unmarked supports are deliberately not required to have their original hidden identities.

Tests: `node --test cube-lab/super-six-spot-cube-triangles/model.test.mjs`. The browser smoke test uses Chromium and Playwright against a local repository HTTP server.
