# Minimal UBJSON reader, used to extract the XGBoost booster embedded in xgboost.pkl.
import struct, zlib
INT = {b'i': ('>b',1), b'U': ('>B',1), b'I': ('>h',2), b'l': ('>i',4), b'L': ('>q',8), b'd': ('>f',4), b'D': ('>d',8)}
class R:
    def __init__(s, b): s.b, s.p = b, 0
    def t(s): c = s.b[s.p:s.p+1]; s.p += 1; return c
    def num(s, c):
        f, n = INT[c]; v = struct.unpack(f, s.b[s.p:s.p+n])[0]; s.p += n; return v
    def length(s): return s.num(s.t())
    def val(s, c=None):
        c = c or s.t()
        if c in INT: return s.num(c)
        if c == b'S': n = s.length(); v = s.b[s.p:s.p+n].decode(); s.p += n; return v
        if c == b'C': v = chr(s.b[s.p]); s.p += 1; return v
        if c == b'T': return True
        if c == b'F': return False
        if c == b'Z': return None
        if c in (b'[', b'{'):
            obj = c == b'{'; typ = cnt = None
            if s.b[s.p:s.p+1] == b'$': s.p += 1; typ = s.t()
            if s.b[s.p:s.p+1] == b'#': s.p += 1; cnt = s.length()
            if typ in INT and not obj and cnt is not None:
                f, n = INT[typ]; v = list(struct.unpack('>' + f[1]*cnt, s.b[s.p:s.p+n*cnt])); s.p += n*cnt; return v
            out = {} if obj else []
            i = 0
            while True:
                if cnt is None and s.b[s.p:s.p+1] in (b']', b'}'): s.p += 1; break
                if cnt is not None and i >= cnt: break
                if obj:
                    k = s.b[s.p:s.p+s.length()] if False else None
                    n = s.length(); k = s.b[s.p:s.p+n].decode(); s.p += n
                    out[k] = s.val(typ)
                else: out.append(s.val(typ))
                i += 1
            return out
        raise ValueError(f'tipo {c!r} en {s.p}')

def booster_from_pkl(path):
    raw = zlib.decompressobj().decompress(open(path, 'rb').read())
    i = raw.find(b'{L\x00\x00\x00\x00\x00\x00\x00\x06Config')
    n = int.from_bytes(raw[i-4:i], 'little')
    return R(raw[i:i+n]).val()
