const { calculateCreatorValuation } = require("../../services/sponsorshipPricingService");

describe("sponsorship pricing numeric inputs", () => {
  const input = {
    estimateMode: "platform_heuristic",
    followers: 10000,
    avgViews: 2500,
    engagementRate: 3.5,
    deliverables: 2,
  };

  it.each(["followers", "avgViews", "engagementRate", "deliverables"])(
    "validates %s before calculating rates",
    async (field) => {
      for (const value of ["abc", "Infinity", "  ", true, [1], {}]) {
        await expect(calculateCreatorValuation({ ...input, [field]: value })).rejects.toThrow(field);
      }
      const result = await calculateCreatorValuation({ ...input, [field]: String(input[field]) });
      const expected = await calculateCreatorValuation(input);
      expect(result.range).toEqual(expected.range);
    }
  );
});
