jest.mock("../../services/aiGateway", () => ({
    completeJson: jest.fn(),
    getStatus: jest.fn(),
}));

const { completeJson, getStatus } = require("../../services/aiGateway");
const { handleAiRequest } = require("../../controller/ai");

function response() {
    const res = { statusCode: 200, body: null };
    res.status = jest.fn(code => { res.statusCode = code; return res; });
    res.json = jest.fn(body => { res.body = body; return res; });
    return res;
}

describe("legacy creator AI endpoint", () => {
    beforeEach(() => jest.clearAllMocks());

    test("does not report development fixture text as successful AI output", async () => {
        getStatus.mockReturnValue({ providerConfigured: false, modelConfigured: false });
        const res = response();

        await handleAiRequest({ body: { prompt: "ideas for a creator" } }, res, jest.fn());

        expect(res.statusCode).toBe(503);
        expect(res.body).toMatchObject({ success: false, code: "AI_PROVIDER_UNAVAILABLE" });
        expect(res.body.data).toBeUndefined();
        expect(completeJson).not.toHaveBeenCalled();
    });

    test("uses the shared gateway and preserves the string response contract", async () => {
        getStatus.mockReturnValue({ providerConfigured: true, modelConfigured: true });
        completeJson.mockResolvedValue({ content: JSON.stringify({ suggestions: ["Teach one small creator workflow"] }) });
        const res = response();

        await handleAiRequest({ body: { prompt: "creator workflows", context: "technology" } }, res, jest.fn());

        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ success: true, data: "Teach one small creator workflow" });
        expect(completeJson).toHaveBeenCalledTimes(1);
    });

    test("rejects invalid prompt shapes before calling a provider", async () => {
        const res = response();
        await handleAiRequest({ body: { prompt: { $ne: "" } } }, res, jest.fn());
        expect(res.statusCode).toBe(400);
        expect(completeJson).not.toHaveBeenCalled();
    });

    test("rejects malformed provider output instead of forwarding it", async () => {
        getStatus.mockReturnValue({ providerConfigured: true, modelConfigured: true });
        completeJson.mockResolvedValue({ content: "not json" });
        const res = response();

        await handleAiRequest({ body: { prompt: "creator workflows" } }, res, jest.fn());

        expect(res.statusCode).toBe(502);
        expect(res.body).toMatchObject({ success: false, code: "AI_INVALID_RESPONSE" });
        expect(res.body.data).toBeUndefined();
    });
});
