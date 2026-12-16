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
UNWIND_ADVISORY = 'File strider-app.exe contains a blocked executable reference to "DNx".'
REQUIRED = {
    "App manifest", "Enterprise Features", "Resource Packages", "Banned file analyzer",
    "Private code signing", "Branding", "Special use capabilities", "ExclusiveTo attribute",
    "Type location", "Type name case-sensitivity", "Type name correctness", "Properties",
    "DPIAwarenessValidation",
}


def reg_is_unwind_data(image):
    """Review only a standalone token inside a verified MSVC C++ IP-to-state map."""
    hits = [m.start() for m in re.finditer(rb"(?<![a-z0-9_])reg(?![a-z0-9_])",image,re.I)]
    if not hits or re.search(rb"r\0e\0g\0(?:\0\0|\.\0)",image,re.I) or re.search(rb"reg\.exe",image,re.I):
        return False
    try:
        pe, = struct.unpack_from("<I",image,60)
        sig, arch, count = struct.unpack_from("<4sHH",image,pe)
        if image[:2] != b"MZ" or sig != b"PE\0\0" or arch != 0x8664:
            return False
        length, = struct.unpack_from("<H",image,pe+20)
        blocks = {}
        for i in range(count):
            name,_,va,size,start = struct.unpack_from("<8sIIII",image,pe+24+length+40*i)
            blocks[name.rstrip(b"\0")] = (start,va,size)
        _,code,size = blocks[b".text"]
        offset,va,length = blocks[b".rdata"]
        if offset+length > len(image): return False
        locations = set()
        # MSVC FuncInfo (0x19930522) contains the count and RVA at offsets 20 and 24.
        for header in re.finditer(b"\x22\x05\x93\x19",image[offset:offset+length]):
            n,rva = struct.unpack_from("<II",image,offset+header.start()+20)
            start = offset+rva-va
            if not 1 <= n <= 4096 or start%4 or start < offset or start+8*n > offset+length:
                continue
            if not any(start <= pos < start+8*n for pos in hits): continue
            rows = list(struct.iter_unpack("<Ii",image[start:start+8*n]))
            if all(code<=ip<code+size and -1<=state<=255 for ip,state in rows) and all(
                    a[0]<b[0] for a,b in zip(rows,rows[1:])):
                locations.update(range(start,start+8*n,8))
        return all(pos in locations and image[pos+3]==0 for pos in hits)
    except (struct.error,KeyError):
        return False


def dnx_is_unwind_data(image):
    """Verify the reported token occurs only in an x64 function-table record."""
    try:
        pe_offset, = struct.unpack_from("<I", image, 0x3C)
        if image[:2] != b"MZ" or image[pe_offset:pe_offset + 4] != b"PE\0\0":
            return False
        machine, sections = struct.unpack_from("<HH", image, pe_offset + 4)
        optional_size, = struct.unpack_from("<H", image, pe_offset + 20)
        optional = pe_offset + 24
        magic, = struct.unpack_from("<H", image, optional)
        if machine != 0x8664 or magic != 0x20B or optional_size < 144:
            return False
        # The PE32+ exception directory (index 3) identifies the actual table.
        table_rva, table_size = struct.unpack_from("<II", image, optional + 136)
        text = None
        debug_ranges = []
        for index in range(sections):
            offset = optional + optional_size + 40 * index
            name, _, section_rva, raw_size, raw = struct.unpack_from("<8sIIII", image, offset)
            if name.rstrip(b"\0") == b".text":
                text = (section_rva, section_rva + raw_size)
            if name.rstrip(b"\0") == b".rdata":
                debug_ranges.append((raw, raw + raw_size))
            if name != b".pdata\0\0":
                continue
            table_start = raw + table_rva - section_rva
            table_end = table_start + table_size
            if not (raw <= table_start < table_end <= min(raw + raw_size, len(image))) or table_size % 12:
                return False
            def ip_map(pos):
                # x64 exception IP-to-state maps in read-only data contain sorted
                # .text RVAs paired with small signed EH state numbers.
                if pos % 4 or not text or not any(a <= pos - 16 and pos + 24 <= b for a,b in debug_ranges):
                    return False
                rows = [struct.unpack_from("<Ii", image, i) for i in range(pos - 16, pos + 24, 8)]
                return (all(text[0] <= addr < text[1] and -1 <= state <= 255 for addr, state in rows)
                        and all(a[0] < b[0] for a,b in zip(rows, rows[1:])))
            matches = tuple(re.finditer(b"dnx", image, re.IGNORECASE))
            return bool(matches) and not re.search(b"d\0n\0x\0", image, re.IGNORECASE) and all(
                ip_map(match.start()) or table_start <= match.start() and match.end() < table_end
                and (match.start() - table_start) % 4 == 0 and image[match.end()] == 0
                for match in matches
            )
    except struct.error:
        return False
    return False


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
                or not messages or {m.casefold() for m in messages} - {m.casefold() for m in reviewed}):
            raise ValueError(f"Review {name} ({outcome}) {messages}")
        warnings.extend(messages)
    if REQUIRED - passed:
        raise ValueError(f"Missing required results {sorted(REQUIRED - passed)}")
    return len(passed), warnings


def regression_checks(root, reviewed):
    # Exercise the failure paths using copies of the real report from this run.
    for case in ["partial", "overall", "identity", "mandatory", "unexpected", "missing", "unknown"]:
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
                          TEXT="Unexpected executable" if case == "unexpected" else sorted(REVIEWED)[0])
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
    reviewed = REVIEWED | {UNWIND_ADVISORY} if dnx_is_unwind_data(executable) else REVIEWED
    if reg_is_unwind_data(executable):
        print("Verified REG bytes are an instruction address in the compiler's exception table.")
        reviewed = reviewed | {'File strider-app.exe contains a blocked executable reference to "rEg".'}
    count, advisory = check(report, reviewed)
    regression_checks(report, reviewed)
    print(f"PASS {count} required WACK tests and 7 negative report checks")
    if advisory:
        print("::warning title=Optional Blocked executables check::Failed on known process references. "
              "Workspace launch may be restricted on Windows in S mode. See the attached XML and release notes.")
        for entry in advisory:
            print(entry)
