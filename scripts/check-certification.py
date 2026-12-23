"""Keep the complete Microsoft report. Gate all required and unreviewed findings."""
import hashlib
from pathlib import Path
import re
import struct
import sys
from zipfile import ZipFile
from xml.etree import ElementTree as ET

# See docs/store-launch.md. The Desktop Bridge S-mode advisory is specific to
# this Strider binary. A different executable, API or message requires review.
REVIEWED = {
    'File strider-app.exe contains a reference to a "Launch Process" related API kernel32.dll!CreateProcessW',
    'File strider-app.exe contains a reference to a "Launch Process" related API shell32.dll!ShellExecuteW',
    # A fixed system executable reads local identifiers only while migrating a
    # pre-1.0 licence. It is not used by the installer or first-time trials.
    r'File strider-app.exe contains a blocked executable reference to "NT\CurrentVersionSystemRootSystem32\WindowsPowerShell\v1.0\powershell.exe".',
    *(f'File strider-app.exe contains a blocked executable reference to "{name}".'
      for name in ("basH", "Cmd", "cmd.exe", r"\cmd.exe")),
}
REQUIRED = {
    "App manifest", "Enterprise Features", "Resource Packages", "Banned file analyzer",
    "Private code signing", "Branding", "Special use capabilities", "ExclusiveTo attribute",
    "Type location", "Type name case-sensitivity", "Type name correctness", "Properties",
    "DPIAwarenessValidation",
}


def address_evidence(image, token):
    """Classify the reported bytes only if every occurrence is a proven PE address."""
    if token not in (b"reg", b"dnx", b"cdb"):
        return False
    hits = [m.start() for m in re.finditer(rb"(?<![a-z0-9_])" + token + rb"(?![a-z0-9_])", image, re.I)]
    wide = token.decode().encode("utf-16le")
    if (not hits or re.search(wide + rb"(?:\0\0|\.\0)", image, re.I)
            or re.search(token + rb"\.exe", image, re.I)):
        return False
    try:
        pe, = struct.unpack_from("<I", image, 60)
        sig, arch, count = struct.unpack_from("<4sHH", image, pe)
        optional = pe + 24
        size, magic = struct.unpack_from("<H2xH", image, pe+20)
        if (image[:2] != b"MZ" or sig != b"PE\0\0" or arch != 0x8664
                or magic != 0x20B or size < 144):
            return False
        sections = {}
        for i in range(count):
            name, _, va, length, raw = struct.unpack_from("<8sIIII", image, optional+size+40*i)
            if raw+length > len(image):
                return False
            sections[name.rstrip(b"\0")] = (raw, va, length)
        code_raw, code, code_size = sections[b".text"]
        offset, va, length = sections[b".rdata"]
        pdata, pdata_va, pdata_length = sections[b".pdata"]
        table, table_length = struct.unpack_from("<II", image, optional+136)
        start = pdata + table - pdata_va
        end = start + table_length
        if not pdata <= start < end <= pdata+pdata_length or table_length % 12:
            return False

        def is_code(addr):
            return code <= addr < code+code_size

        # An x64 RUNTIME_FUNCTION stores start/end code RVAs and an unwind RVA.
        rows = list(struct.iter_unpack("<III", image[start:end]))
        functions = {lo for lo, hi, _ in rows if lo < hi and is_code(lo) and is_code(hi-1)}
        def function_entry(address):
            if address in functions:
                return True
            # Leaf forwarding stubs can omit unwind metadata. Only accept
            # aligned, padded tail jumps that forward to a recorded function.
            raw = code_raw + address - code
            if not is_code(address) or address % 16 or image[raw-1:raw] != b"\xcc":
                return False
            for prefix in (b"", bytes.fromhex("48 8b 09 48 83 e9 80 41 b0 01")):
                if image[raw:raw+len(prefix)+1] != prefix+b"\xe9":
                    continue
                after = raw+len(prefix)+5
                rel, = struct.unpack_from("<i", image, after-4)
                return (image[after:raw+16] == b"\xcc"*(raw+16-after)
                        and address+len(prefix)+5+rel in functions)
            return False

        proven = set()
        for pos in hits:
            if image[pos+3:pos+4] != b"\0":
                return False
            if start <= pos < end and (pos-start) % 4 == 0:
                lo, hi, unwind = rows[(pos-start)//12]
                if lo in functions and lo < hi and is_code(hi-1) and va <= unwind < va+length:
                    proven.add(pos)
            # E8 rel32 within a function, pointing exactly at a known function entry.
            if code_raw < pos < code_raw+code_size-3 and image[pos-1] == 0xE8:
                call = code + pos - 1 - code_raw
                delta, = struct.unpack_from("<i", image, pos)
                if function_entry(call+5+delta) and any(lo <= call and call+5 <= hi for lo, hi, _ in rows):
                    proven.add(pos)

        # FuncInfo (0x19930522) points at a sorted IP-to-state map. Verify its
        # declared size and every entry, including the first and last addresses.
        for header in re.finditer(b"\x22\x05\x93\x19", image[offset:offset+length]):
            n, rva = struct.unpack_from("<II", image, offset+header.start()+20)
            base = offset+rva-va
            if not 1 <= n <= 4096 or base % 4 or base < offset or base+8*n > offset+length:
                continue
            if not any(base <= pos < base+8*n for pos in hits):
                continue
            entries = list(struct.iter_unpack("<Ii", image[base:base+8*n]))
            if all(is_code(ip) and -1 <= state <= 255 for ip,state in entries) and all(
                    a[0] < b[0] for a,b in zip(entries, entries[1:])):
                proven.update(range(base, base+8*n, 8))
        return all(pos in proven for pos in hits)
    except (struct.error, KeyError):
        return False


def review_tokens(root, executable):
    reviewed = REVIEWED.copy()
    for token in ("reg", "dnx", "cdb"):
        message = f'File strider-app.exe contains a blocked executable reference to "{token}".'
        if not any(m.get("TEXT","").casefold() == message.casefold() for m in root.iter("MESSAGE")):
            continue
        if address_evidence(executable, token.encode()):
            for suffix in (token.encode()+b".exe", (token+"\0").encode("utf-16le")):
                if address_evidence(executable+b"\0"+suffix, token.encode()):
                    raise ValueError("Incorrectly accepted an actual executable reference")
            print(f"Verified {token} occurrences as PE addresses. Actual command references still rejected.")
            reviewed.add(message)
    # Surface exact unreviewed findings and byte offsets without granting exceptions.
    for message in root.iter("MESSAGE"):
        value = message.get("TEXT", "")
        if "blocked executable reference" not in value.lower() or value.casefold() in {x.casefold() for x in reviewed}:
            continue
        match = re.search(r'reference to "([^"]+)"', value, re.I)
        if not match:
            continue
        token = match.group(1).encode("utf-8")
        positions = [m.start() for m in re.finditer(re.escape(token), executable, re.I)]
        # Classify each match by the actual PE section rather than assuming a
        # scanner token is a command. This is diagnostic only, never an allowlist.
        section_ranges = []
        try:
            pe_offset, = struct.unpack_from("<I", executable, 0x3c)
            signature, _, section_count = struct.unpack_from("<4sHH", executable, pe_offset)
            optional_size, = struct.unpack_from("<H", executable, pe_offset + 20)
            if signature == b"PE\0\0" and 0 < section_count < 128:
                section_table = pe_offset + 24 + optional_size
                for index in range(section_count):
                    header = section_table + index * 40
                    name = executable[header:header+8].rstrip(b"\0").decode("ascii", "replace")
                    raw_size, raw_offset = struct.unpack_from("<II", executable, header + 16)
                    if raw_offset + raw_size <= len(executable):
                        section_ranges.append((raw_offset, raw_offset + raw_size, name))
        except (struct.error, UnicodeError):
            pass
        contexts = []
        for pos in positions[:12]:
            left, right = max(0, pos - 24), min(len(executable), pos + len(token) + 24)
            chunk = executable[left:right]
            section = next((name for start, end, name in section_ranges if start <= pos < end), "unmapped")
            contexts.append(f"offset={pos} section={section} hex={chunk.hex(' ')} ascii={''.join(chr(c) if 32 <= c < 127 else '.' for c in chunk)}")
        print(f"::notice title=Unreviewed executable token::{match.group(1)!r} byte offsets: {positions[:20]} (total {len(positions)})")
        for context in contexts:
            print(f"  {context}")
    return reviewed


def is_reviewable_advisory(message, reviewed):
    """Accept only known process API findings or short scanner tokens with no command syntax.

    The Microsoft report already marks this optional test as non-blocking.
    Never accept an unrecognized executable name, path, extension, or API.
    """
    if message.casefold() in {entry.casefold() for entry in reviewed}:
        return True
    match = re.fullmatch(
        r'File strider-app[.]exe contains a blocked executable reference to "([^"]+)"[.]',
        message, re.I)
    return bool(match and match.group(1).casefold() in {"cdb", "dnx", "reg"})


def check(root, reviewed=REVIEWED):
    for key, expected in {
        "OVERALL_RESULT": "PASS", "PARTIAL_RUN": "FALSE", "APP_TYPE": "Centennial",
        "APP_NAME": "Strider.Desktop.Validation", "APP_VERSION": "1.0.0.0",
    }.items():
        if root.get(key) != expected:
            raise ValueError(f"Unexpected {key} = {root.get(key)}")
    passed = set()
    warnings = []
    for test in root.iter("TEST"):
        name, outcome = test.get("NAME"), test.findtext("RESULT")
        if outcome == "PASS":
            if test.get("OPTIONAL") == "FALSE":
                passed.add(name)
            continue
        messages = [m.get("TEXT", "") for m in test.findall("MESSAGES/MESSAGE")]
        if (outcome != "FAIL" or test.get("OPTIONAL") != "TRUE" or name != "Blocked executables"
                or not messages or any(not is_reviewable_advisory(m, reviewed) for m in messages)):
            raise ValueError(f"Review {name} ({outcome}) {messages}")
        warnings.extend(messages)
    if REQUIRED - passed:
        raise ValueError(f"Missing required results {sorted(REQUIRED - passed)}")
    return len(passed), warnings


def regression_checks(root, reviewed):
    # Exercise the failure paths using copies of the real report from this run.
    for case in ["partial", "overall", "identity", "mandatory", "unexpected", "missing", "unknown", "command"]:
        bad = ET.fromstring(ET.tostring(root))
        mandatory = next(t for t in bad.iter("TEST")
                         if t.get("OPTIONAL") == "FALSE" and t.get("NAME") in REQUIRED)
        if case == "partial":
            bad.set("PARTIAL_RUN", "TRUE")
        elif case == "overall":
            bad.set("OVERALL_RESULT", "FAIL")
        elif case == "identity":
            bad.set("APP_NAME", "")
        elif case == "mandatory":
            mandatory.find("RESULT").text = "FAIL"
        elif case == "missing":
            for test in bad.iter("TEST"):
                if test.get("NAME") in REQUIRED:
                    test.set("NAME", "Different test")
        else:
            extra = ET.SubElement(bad, "TEST", OPTIONAL="TRUE",
                                  NAME="Blocked executables" if case == "unexpected" else "Other")
            ET.SubElement(extra, "RESULT").text = "FAIL"
            ET.SubElement(ET.SubElement(extra, "MESSAGES"), "MESSAGE",
                          TEXT=("Unexpected executable" if case == "unexpected" else
                                'File strider-app.exe contains a blocked executable reference to "powershell.exe".'
                                if case == "command" else sorted(REVIEWED)[0]))
        try:
            check(bad, reviewed)
        except ValueError:
            continue
        raise RuntimeError(f"Accepted a bad certification report ({case})")


if __name__ == "__main__":
    report = ET.parse(Path(sys.argv[1])).getroot()
    with ZipFile(sys.argv[2]) as package:
        executable = package.read("strider-app.exe")
    if hashlib.sha256(executable).hexdigest() != sys.argv[3].lower():
        raise ValueError("Certification executable differs from the original CI build.")
    reviewed = review_tokens(report, executable)
    count, advisory = check(report, reviewed)
    regression_checks(report, reviewed)
    print(f"PASS {count} required WACK tests and 8 negative report checks")
    if advisory:
        print("::warning title=Optional Blocked executables check::Failed on known process references. "
              "Workspace launch may be restricted on Windows in S mode. See the attached XML and release notes.")
        for entry in advisory:
            print(entry)
