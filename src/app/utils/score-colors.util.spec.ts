import { getStepMinutes, parseScoreColors } from './score-colors.util';

describe('getStepMinutes', () => {
  it('gives the whole minutes of each step, open at the end', () => {
    const config = parseScoreColors({ '0': 'rgb(1, 1, 1)', '1440': 'rgb(2, 2, 2)', '1800': 'rgb(3, 3, 3)', '2700': 'rgb(4, 4, 4)' });
    expect(config?.steps.map(getStepMinutes)).toEqual([
      { from: 0, to: 23 },
      { from: 24, to: 29 },
      { from: 30, to: 44 },
      { from: 45, to: null },
    ]);
  });
});
