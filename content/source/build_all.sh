set -e
cd /tmp/c2
python3 build_a1.py >/dev/null && python3 transform.py /tmp/c2/A1.json dlg_a1 >/dev/null
python3 build_a2.py >/dev/null && python3 transform.py /tmp/c2/A2.json dlg_a2 >/dev/null
python3 vocab_merge.py
python3 sprav.py
python3 mock_add.py
python3 build_b1.py >/dev/null && python3 transform.py /tmp/c2/B1.json dlg_b1 >/dev/null
python3 vocab_merge_b1.py
python3 sprav_b1.py
python3 build_b2.py >/dev/null && python3 transform.py /tmp/c2/B2.json dlg_b2 >/dev/null
python3 vocab_merge_b2.py
python3 sprav_b2.py
python3 build_c1.py >/dev/null && python3 transform.py /tmp/c2/C1.json dlg_c1 >/dev/null
python3 vocab_merge_c1.py
python3 sprav_c1.py
python3 build_c2.py >/dev/null && python3 transform.py /tmp/c2/C2.json dlg_c2 >/dev/null
python3 vocab_merge_c2.py
python3 sprav_c2.py
