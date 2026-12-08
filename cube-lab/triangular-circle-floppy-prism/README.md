# Triangular Circle Floppy Prism

The pCubes entry `Other forms/Prism/Triangular Prism/Face Turning/Triangular Circle Floppy Prism.xml` describes a triangular disc with 120° body turns and a circle at each end. The circle patches are above and below the body’s axial turn region: a body spin leaves them in place. A horizontal half-turn moves both the body pieces and the circle patches that share its chosen side. This is not a color variant of the pentagonal Floppy.

The three cutting planes partition both the triangle and the circular overlay into seven regions. Legality and captures use exact integer region masks under dihedral poses and do not use the display’s polygon approximations. The two circular overlays share a pose for each paired region, because all allowed moves capture both or neither. The archive's misspelled `FixedLaye1rs` attribute is not interpreted as a fixed-layer restriction; its single 180° horizontal angle applies to both sides of each plane.

Reverse BFS covers all 82,944 reachable labeled poses and gives shortest solutions with a diameter of 10. Its complete replay test solves every state exactly. **Manual moves → Show state / Import state** exposes the JSON array without scramble history.

```sh
node --test cube-lab/triangular-circle-floppy-prism/model.test.mjs
# Serve the repo root on port 8544:
node cube-lab/triangular-circle-floppy-prism/browser-smoke.cjs
```
