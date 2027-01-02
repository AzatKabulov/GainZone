"""Decode the app's GZM2 mannequin into numpy arrays (three.js space: Y up, front +Z)."""

import base64, json, struct
import numpy as np


def load(path):
    payload = json.load(open(path))
    buf = base64.b64decode(payload['data'])
    assert buf[:4] == b'GZM2'
    nv, ni, nm = struct.unpack_from('<IIB', buf, 4)
    off = 14
    lo = np.array(struct.unpack_from('<3f', buf, off))
    hi = np.array(struct.unpack_from('<3f', buf, off + 12))
    off += 24
    names = []
    for _ in range(nm):
        l = buf[off]
        names.append(buf[off + 1 : off + 1 + l].decode())
        off += 1 + l + 12
    q = np.frombuffer(buf, '<u2', nv * 3, off).reshape(-1, 3)
    off += nv * 6
    pos = lo + q * ((hi - lo) / 65535.0)
    nrm = np.frombuffer(buf, 'i1', nv * 3, off).reshape(-1, 3) / 127.0
    off += nv * 3
    shorts = np.frombuffer(buf, 'u1', nv, off) / 255.0
    off += nv
    ao = np.frombuffer(buf, 'u1', nv, off) / 255.0
    off += nv
    m0 = np.frombuffer(buf, 'u1', nv, off)
    off += nv
    w0 = np.frombuffer(buf, 'u1', nv, off) / 255.0
    off += nv
    m1 = np.frombuffer(buf, 'u1', nv, off)
    off += nv
    w1 = np.frombuffer(buf, 'u1', nv, off) / 255.0
    off += nv
    faces = np.frombuffer(buf, '<u2', ni, off).reshape(-1, 3).astype(np.int64)
    return dict(pos=pos, nrm=nrm, shorts=shorts, ao=ao, m0=m0, w0=w0, m1=m1, w1=w1, faces=faces, names=names)
