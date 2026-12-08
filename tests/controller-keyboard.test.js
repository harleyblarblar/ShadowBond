const assert = require("node:assert/strict");
const config = require("../shared/config");
const { createMapper } = require("../public/js/controller-keyboard");

const mapper = createMapper(config.controller.keymap);
const neutral = { left: false, right: false, crouch: false, block: false };

assert.deepEqual(mapper.handleKeyDown("KeyA").state, {
  left: true,
  right: false,
  crouch: false,
  block: false
}, "KeyA should hold left");
assert.deepEqual(mapper.handleKeyDown("KeyD").state, neutral, "opposite directions should cancel");
assert.deepEqual(mapper.handleKeyUp("KeyD").state.left, true, "releasing right should restore left");
mapper.handleKeyUp("KeyA");

const jump = mapper.handleKeyDown("KeyW");
assert.deepEqual(jump.actions, ["jump"], "the first jump key press should trigger one action");
assert.deepEqual(mapper.handleKeyDown("KeyW", true).actions, [], "repeated keydown should not retrigger jump");
assert.deepEqual(mapper.handleKeyDown("KeyW").actions, [], "a duplicate held keydown should be ignored");
mapper.handleKeyUp("KeyW");

mapper.handleKeyDown("KeyI");
mapper.handleKeyDown("ShiftLeft");
mapper.handleKeyUp("KeyI");
assert.equal(mapper.getState().block, true, "either block key should keep block held");
mapper.handleKeyUp("ShiftLeft");
assert.equal(mapper.getState().block, false, "block should clear after both keys release");

mapper.handleKeyDown("KeyA");
mapper.handleKeyDown("KeyS");
mapper.handleKeyDown("KeyJ");
assert.equal(mapper.isActionPressed("light"), true);
assert.deepEqual(mapper.handleBlur().state, neutral, "blur should clear every held key");
assert.equal(mapper.isActionPressed("light"), false, "blur should clear pressed actions");
assert.equal(mapper.isMapped("Enter"), true);

console.log("Controller keyboard assertions passed");
