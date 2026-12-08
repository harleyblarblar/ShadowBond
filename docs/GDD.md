# Game Design Notes

## Controller

The controller supports phone touch and optional desktop/laptop keyboard input at the same time. Keyboard inputs are a client-side convenience layer and use the same held-state and discrete-action events as the touch controls; the server protocol and authority are unchanged. During the lobby, movement and attacks pose the hero locally, Enter toggles READY, and E sends the lobby victory pose.

| Action | Keyboard |
|---|---|
| Move left / right (hold) | A or Left Arrow / D or Right Arrow |
| Jump (press) | W or Up Arrow or Space |
| Crouch / drop through (hold) | S or Down Arrow |
| Light / Heavy / Special (press) | J / K / L |
| Block (hold) | I or Left Shift |
| READY / CANCEL READY | Enter |
| Victory pose | E |

Use physical `event.code` mappings so letter keys remain consistent across keyboard layouts. Opposing left/right inputs cancel. Release all held input on blur, page hide, or connection loss.

The full controller layout, touch behavior, and network event contract live in [SPEC.md](./SPEC.md#5-mobile-controller).
