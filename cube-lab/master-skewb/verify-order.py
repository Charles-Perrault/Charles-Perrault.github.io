"""Optional independent certificate using SymPy and the production move maps."""
import json
from pathlib import Path
from subprocess import check_output
from sympy.combinatorics import Permutation, PermutationGroup

raw = check_output(["node", "--input-type=module", "-e", """import {cornerDestinations as corners,rexDestinations as rex} from './model.mjs';
console.log(JSON.stringify({corners,rex}));
"""], cwd=Path(__file__).resolve().parent)
data = json.loads(raw)
corners = data["corners"]
rex = data["rex"]
def order(gens):
    return PermutationGroup([Permutation(p) for p in gens]).order()

full = order([r + [i + len(r) for i in c] for r, c in zip(rex, corners)])
projection = order(rex)
corner_image = order(corners)
assert (full, projection, corner_image) == (519174587406715854331576320000000, 4945650314421542584320000000, 104976)
assert full // projection == corner_image
print("Complete corner-only subgroup certified:", corner_image)
