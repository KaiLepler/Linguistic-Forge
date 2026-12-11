import { describe, it, expect } from 'vitest';

// Extracted logic from server for testing
function setDeepValue(obj: any, path: string[], value: any) {
  let current = obj;
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]];
  }
  current[path[path.length - 1]] = value;
}

describe('Linguistic Forge Engine Utils', () => {
  it('correctly updates nested JSON values without breaking structure', () => {
    const data = {
      ui: {
        buttons: {
          submit: "Submit",
          cancel: "Cancel"
        },
        header: "Welcome"
      }
    };

    setDeepValue(data, ["ui", "buttons", "submit"], "Einreichen");
    
    expect(data.ui.buttons.submit).toBe("Einreichen");
    expect(data.ui.buttons.cancel).toBe("Cancel");
    expect(data.ui.header).toBe("Welcome");
  });

  it('handles flat JSON objects', () => {
    const data = { key: "old" };
    setDeepValue(data, ["key"], "new");
    expect(data.key).toBe("new");
  });
});
