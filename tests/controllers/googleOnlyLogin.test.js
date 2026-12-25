jest.mock("../../connect", () => jest.fn().mockResolvedValue());
jest.mock("../../model/user", () => ({
  findOne: jest.fn(),
}));
jest.mock("../../utils/loginAttemptManager", () => ({
  checkIfLoginLocked: jest.fn().mockResolvedValue(false),
  recordFailedLoginAttempt: jest.fn().mockResolvedValue(),
  clearLoginAttempts: jest.fn().mockResolvedValue(),
  getRemainingLoginLockoutTime: jest.fn().mockResolvedValue(0),
  checkIfResetLocked: jest.fn().mockResolvedValue(false),
  recordFailedResetAttempt: jest.fn().mockResolvedValue(),
  clearResetAttempts: jest.fn().mockResolvedValue(),
  getRemainingResetLockoutTime: jest.fn().mockResolvedValue(0),
}));
jest.mock("../../utils/requestType", () => ({
  wantsHtml: jest.fn().mockReturnValue(false),
}));
jest.mock("../../utils/passwordHash", () => {
  const actual = jest.requireActual("../../utils/passwordHash");
  return {
    ...actual,
    verifyPassword: jest.fn((...args) => actual.verifyPassword(...args)),
  };
});

const passwordHash = require("../../utils/passwordHash");
const User = require("../../model/user");
const {
  recordFailedLoginAttempt,
} = require("../../utils/loginAttemptManager");
const { login } = require("../../controller/auth");

describe("Google-only password login (#979)", () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = {
      body: {
        email: "googleonly@example.com",
        password: "AnyPassword123!",
      },
      headers: { accept: "application/json" },
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      redirect: jest.fn(),
      render: jest.fn(),
      cookie: jest.fn(),
    };
    next = jest.fn();
    jest.clearAllMocks();
    require("../../utils/requestType").wantsHtml.mockReturnValue(false);
    require("../../utils/loginAttemptManager").checkIfLoginLocked.mockResolvedValue(false);
  });

  it("returns generic 401 instead of 500 when account has no password hash", async () => {
    const user = {
      email: "googleonly@example.com",
      authProvider: "google",
      password: undefined,
      isVerified: true,
    };
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

    await login(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid email or password",
    });
    expect(recordFailedLoginAttempt).toHaveBeenCalledWith("googleonly@example.com");
    expect(passwordHash.verifyPassword).toHaveBeenCalled();
    const [, hashArg] = passwordHash.verifyPassword.mock.calls[0];
    expect(hashArg).toBe(passwordHash.getDummyHash());
  });
});
