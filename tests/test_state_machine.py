import pytest

from app.core.state_machine import ACTIVE, ALLOWED, TERMINAL, InvalidTransition, OrderState as S, check_transition


def test_happy_paths():
    for a, b in [(S.AWAITING_FLAVOUR, S.AWAITING_PAYMENT), (S.AWAITING_PAYMENT, S.READY_TO_START),
                 (S.READY_TO_START, S.DISPENSING), (S.DISPENSING, S.DONE)]:
        check_transition(a, b)


@pytest.mark.parametrize("a,b", [
    (S.DONE, S.DISPENSING), (S.CANCELLED, S.READY_TO_START), (S.AWAITING_PAYMENT, S.DISPENSING),
    (S.DISPENSING, S.CANCELLED), (S.READY_TO_START, S.READY_TO_START), (S.DISPENSE_FAILED, S.DONE)])
def test_illegal_transitions_raise(a, b):
    with pytest.raises(InvalidTransition):
        check_transition(a, b)


def test_terminal_states_have_no_exits_and_sets_partition():
    assert not (ACTIVE & TERMINAL)
    assert set(S) == ACTIVE | TERMINAL
    for s in TERMINAL:
        assert s not in ALLOWED
