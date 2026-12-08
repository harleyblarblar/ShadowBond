(function exposeKeyboardMapper(root) {
  function createMapper(keymap = {}) {
    const pressedCodes = new Set();
    const held = keymap.held || {};
    const actions = keymap.actions || {};
    const commands = keymap.commands || {};

    function codesFor(group, name) {
      return Array.isArray(group[name]) ? group[name] : [];
    }

    function getState() {
      const rawLeft = codesFor(held, "left").some((code) => pressedCodes.has(code));
      const rawRight = codesFor(held, "right").some((code) => pressedCodes.has(code));
      return {
        left: rawLeft && !rawRight,
        right: rawRight && !rawLeft,
        crouch: codesFor(held, "crouch").some((code) => pressedCodes.has(code)),
        block: codesFor(held, "block").some((code) => pressedCodes.has(code))
      };
    }

    function changedState(before, after) {
      return Object.keys(after).some((key) => before[key] !== after[key]);
    }

    function isMapped(code) {
      return [held, actions, commands].some((group) =>
        Object.keys(group).some((name) => codesFor(group, name).includes(code))
      );
    }

    function isActionPressed(action) {
      const codes = action === "block"
        ? codesFor(held, action)
        : codesFor(actions, action);
      return codes.some((code) => pressedCodes.has(code));
    }

    function handleKeyDown(code, repeat = false) {
      const before = getState();
      if (typeof code !== "string" || repeat || pressedCodes.has(code)) {
        return { changed: false, state: before, actions: [], commands: [] };
      }

      const activeActions = new Set(
        Object.keys(actions).filter((action) => isActionPressed(action))
      );
      pressedCodes.add(code);
      const state = getState();
      const triggeredActions = Object.keys(actions).filter((action) =>
        !activeActions.has(action)
        && isActionPressed(action)
        && codesFor(actions, action).includes(code)
      );
      const triggeredCommands = Object.keys(commands).filter((command) =>
        codesFor(commands, command).includes(code)
      );
      return {
        changed: changedState(before, state),
        state,
        actions: triggeredActions,
        commands: triggeredCommands
      };
    }

    function handleKeyUp(code) {
      const before = getState();
      if (!pressedCodes.delete(code)) {
        return { changed: false, state: before, actions: [], commands: [] };
      }
      const state = getState();
      return { changed: changedState(before, state), state, actions: [], commands: [] };
    }

    function handleBlur() {
      const before = getState();
      pressedCodes.clear();
      const state = getState();
      return { changed: changedState(before, state), state, actions: [], commands: [] };
    }

    return {
      getState,
      handleKeyDown,
      handleKeyUp,
      handleBlur,
      isMapped,
      isActionPressed
    };
  }

  const api = { createMapper };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ShadowBoundKeyboard = api;
})(typeof window !== "undefined" ? window : null);
