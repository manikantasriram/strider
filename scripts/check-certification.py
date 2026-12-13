"""Keep the complete Microsoft report. Gate all required and unreviewed findings."""
from pathlib import Path
import sys
from xml.etree import ElementTree as ET

# See docs/store-launch.md. The Desktop Bridge S-mode advisory is specific to
# this Strider binary. A different executable, API or message requires review.
REVIEWED = {
    'File strider-app.exe contains a reference to a "Launch Process" related API kernel32.dll!CreateProcessW',
    'File strider-app.exe contains a reference to a "Launch Process" related API shell32.dll!ShellExecuteW',
    *(f'File strider-app.exe contains a blocked executable reference to "{name}".'
      for name in ("basH", "Cmd", "cmd.exe", r"\cmd.exe")),
}
REQUIRED = {
    "App manifest", "Enterprise Features", "Resource Packages", "Banned file analyzer",
    "Private code signing", "Branding", "Special use capabilities", "ExclusiveTo attribute",
    "Type location", "Type name case-sensitivity", "Type name correctness", "Properties",
    "DPIAwarenessValidation",
}


def check(root):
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
                or not messages or set(messages) - REVIEWED):
            raise ValueError(f"Review {name} ({outcome}) {messages}")
        warnings.extend(messages)
    if REQUIRED - passed:
        raise ValueError(f"Missing required results {sorted(REQUIRED - passed)}")
    return len(passed), warnings


def regression_checks(root):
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
            check(bad)
        except ValueError:
            continue
        raise RuntimeError(f"Accepted a bad certification report ({case})")


if __name__ == "__main__":
    report = ET.parse(Path(sys.argv[1])).getroot()
    count, advisory = check(report)
    regression_checks(report)
    print(f"PASS {count} required WACK tests and 7 negative report checks")
    if advisory:
        print("::warning title=Optional Blocked executables check::Failed on known process references. "
              "Workspace launch may be restricted on Windows in S mode. See the attached XML and release notes.")
        for entry in advisory:
            print(entry)
