"""Where things are. Everything that is made on the way goes to work/, which is not in git."""

from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1]
MESH = APP / 'src' / 'data' / 'anatomyMesh.json'
WORK = HERE / 'work'
HEAT = WORK / 'heat.npz'
