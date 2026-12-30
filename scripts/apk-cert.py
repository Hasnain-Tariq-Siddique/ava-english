"""Prints the SHA-256 fingerprint of the certificate an APK is signed with (APK signature scheme v2)."""
import hashlib
import struct
import sys

b = open(sys.argv[1], 'rb').read()
end_rec = b.rfind(b'PK\x05\x06')
cd = struct.unpack('<I', b[end_rec + 16:end_rec + 20])[0]
if b[cd - 16:cd] != b'APK Sig Block 42':
    sys.exit('not signed')
size = struct.unpack('<Q', b[cd - 24:cd - 16])[0]
p, end = cd - size, cd - 24


def part(d, o):
    n = struct.unpack('<I', d[o:o + 4])[0]
    return d[o + 4:o + 4 + n], o + 4 + n


while p < end:
    n, block = struct.unpack('<QI', b[p:p + 12])
    v = b[p + 12:p + 8 + n]
    p += 8 + n
    if block == 0x7109871a:
        signer = part(part(v, 0)[0], 0)[0]
        data = part(signer, 0)[0]
        _, o = part(data, 0)
        print(hashlib.sha256(part(part(data, o)[0], 0)[0]).hexdigest())
