import { RANK_KING_THEMES } from './rank-king-themes';

describe('thèmes de Rank King', () => {
  it('en compte 80, tous non vides et uniques', () => {
    expect(RANK_KING_THEMES).toHaveLength(80);
    expect(RANK_KING_THEMES.every((t) => t.trim().length > 0)).toBe(true);
    const normalised = RANK_KING_THEMES.map((t) =>
      t.trim().toLowerCase().replace(/[’']/g, "'"),
    );
    expect(new Set(normalised).size).toBe(80);
  });

  it('sont tous formulés comme une question de classement', () => {
    for (const theme of RANK_KING_THEMES) {
      expect(theme).toMatch(/^Qui .+ \?$/);
    }
  });
});
