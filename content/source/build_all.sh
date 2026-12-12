set -e
cd /tmp/c2
python3 build_a1.py >/dev/null && python3 transform.py /tmp/c2/A1.json dlg_a1 >/dev/null
python3 build_a2.py >/dev/null && python3 transform.py /tmp/c2/A2.json dlg_a2 >/dev/null
python3 vocab_merge.py
python3 sprav.py
python3 mock_add.py
