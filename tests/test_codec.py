from app.protocol import codec
from app.protocol.enums import Drink, PayMode, Strength
from app.protocol.messages import (DispenseStatus, DrinkReady, DrinkSelected, ErrorReport,
                                   SettingsRejected, Unknown)
from app.protocol.table import ProtocolTable

T = ProtocolTable()


def test_dispense_commands_match_main_py():
    # main.py: [9, drink, flavour, 1] (UPI) / [9, drink, flavour, 2] (cash); milk & water omit flavour
    assert codec.cmd_dispense(Drink.COFFEE, PayMode.UPI, Strength.LIGHT) == [9, 1, 1, 1]
    assert codec.cmd_dispense(Drink.COFFEE, PayMode.CASH, Strength.MEDIUM) == [9, 1, 2, 2]
    assert codec.cmd_dispense(Drink.BLACK_COFFEE, PayMode.UPI, Strength.STRONG) == [9, 2, 4, 1]  # 3 -> 4
    assert codec.cmd_dispense(Drink.MILK, PayMode.UPI, None) == [9, 3, 1]
    assert codec.cmd_dispense(Drink.HOT_WATER, PayMode.CASH, None) == [9, 4, 2]


def test_simple_commands():
    assert codec.req_counts() == [1, 1]
    assert codec.req_settings() == [1, 2]
    assert codec.req_timing_temp() == [1, 3]
    assert codec.req_reset_counts() == [1, 4]
    assert codec.cmd_service(True) == [1, 5, 1]
    assert codec.cmd_service(False) == [1, 5, 0]
    assert codec.cmd_error_ack(3) == [14, 3]
    assert codec.cmd_cleaning() == [7, 6, 1]
    assert codec.cmd_decoction_ack() == [7, 2, 2]
    assert codec.cmd_update_coffee(50, 120) == [2, 1, 50, 120]


def test_decode_ready_dispense_select():
    assert codec.decode([3, 1, 1], T) == DrinkReady(Drink.COFFEE, True)
    assert codec.decode([3, 3, 0], T) == DrinkReady(Drink.MILK, False)
    assert codec.decode([13, 2, 1], T) == DispenseStatus(Drink.BLACK_COFFEE, True)
    assert codec.decode([13, 2, 0], T) == DispenseStatus(Drink.BLACK_COFFEE, False)
    assert codec.decode(list(T.select_key(Drink.HOT_WATER)) + [0], T) == DrinkSelected(Drink.HOT_WATER)


def test_decode_errors_and_garbage_never_raise():
    assert isinstance(codec.decode([4, 2, 0], T), ErrorReport)
    assert isinstance(codec.decode([4, 5, 0], T), SettingsRejected)
    for junk in (None, 5, "x", [], [1], ["a", "b"], [11, 1], {"a": 1}, [3, 1, "zz"]):
        assert isinstance(codec.decode(junk, T), Unknown)


def test_decoder_json_table_loading():
    entries = [{"fun_type": 0, "msg_type": 0, "message": ""} for _ in range(48)]
    entries[0] = {"fun_type": 11, "msg_type": 1}
    for i, m in zip((6, 7, 8, 9), (1, 2, 3, 4)):
        entries[i] = {"fun_type": 3, "msg_type": m}
    for i, m in zip((10, 11, 12, 13), (1, 2, 3, 4)):
        entries[i] = {"fun_type": 13, "msg_type": m}
    entries[14] = {"fun_type": 4, "msg_type": 1, "message": "Water tank empty"}
    entries[40] = {"fun_type": 8, "msg_type": 1}
    entries[41] = {"fun_type": 8, "msg_type": 2}
    entries[42] = {"fun_type": 9, "msg_type": 3}
    entries[43] = {"fun_type": 9, "msg_type": 4}
    t = ProtocolTable.from_entries(entries)
    assert t.select[(9, 3)] == Drink.MILK and t.select[(8, 1)] == Drink.COFFEE
    assert t.error_text(4, 1) == "Water tank empty"
