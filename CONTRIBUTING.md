# 🤝 Contributing to CreatorOS

Thank you for wanting to contribute to CreatorOS! We're excited to have you help build the future of creator tools.

## 🚀 Quick Start

1. **Fork the repository**
   ```bash
   git clone https://github.com/YOUR_USERNAME/CreatorOS.git
   cd CreatorOS
   ```

2. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

3. **Make your changes** and commit
   ```bash
   git commit -m "feat: add amazing feature"
   ```

4. **Push and create a PR**
   ```bash
   git push origin feature/your-feature-name
   ```

---

## 📋 Before You Start

### Pick an Issue
- 🟢 **Good First Issues**: Perfect for newcomers
- 🟡 **Help Wanted**: Medium complexity
- 🔴 **Complex Issues**: For experienced contributors

### Ask Questions
- Comment on the issue to express interest
- Ask clarifications before starting work
- Check if someone is already working on it

---

## 💻 Development Setup

Use the [README quick start](README.md#quick-start) for the isolated demo, or follow the local development instructions there to keep your data between restarts. Run `npm ci` in your fork to install the locked dependencies.

### Running tests

Use a clean shell with `MONGODB_URI` unset. Jest uses a disposable database in this mode. Stop the local demo before starting browser tests on the same port.

```sh
npm run build
npm test -- --runInBand
```

See the [testing guide](docs/TESTING.md) for focused suites and browser prerequisites.

---

## 🎯 Types of Contributions

### 🐛 Bug Reports
- Use the **Bug Report** template
- Include steps to reproduce
- Provide environment details
- Add screenshots if applicable

### ✨ Feature Requests
- Use the **Feature Request** template
- Explain the problem and solution
- Describe use cases
- Link related issues

### 📚 Documentation
- Fix typos and clarity
- Add examples
- Improve guides
- Update outdated content

### 💬 Questions
- Use the **Question** template
- Share context
- Help others in discussions

---

## 📝 Code Style

### Commit Messages
Follow the conventional commits format:

```
type(scope): subject

body (optional)

footer (optional)
```

**Types**: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

**Examples**:
```
feat(auth): add two-factor authentication
fix(dashboard): resolve chart rendering issue
docs: update API documentation
```

### Code Formatting
- Use **2 spaces** for indentation
- Follow the existing formatting in the files you edit.
- Use meaningful variable names

### JavaScript Conventions
```javascript
// ✅ Good
const getUserData = (userId) => {
  // implementation
};

// ❌ Avoid
function get_user_data(x) {
  // implementation
}
```

---

## 🔍 Code Review Process

### What We Look For
✅ **Functionality**: Does it work as intended?  
✅ **Testing**: Is it covered by tests?  
✅ **Documentation**: Are changes documented?  
✅ **Performance**: Does it scale?  
✅ **Security**: No vulnerabilities?  

### Review Timeline
- Usually reviewed within **24-48 hours**
- Complex changes may take longer
- We'll provide constructive feedback
- Please respond to comments

### Common Feedback
- "Can you add a test for this?"
- "Please update the docs"
- "This could be simplified"
- "Consider performance implications"

---

## ✅ PR Checklist

Before submitting, ensure:

- [ ] You've tested your changes locally
- [ ] Commit messages are clear
- [ ] PR title follows convention
- [ ] PR description is detailed
- [ ] Related issue is linked
- [ ] You've added tests (if applicable)
- [ ] You've updated documentation
- [ ] No merge conflicts
- [ ] CI/CD passes

---

## 📦 Pull Request Template

```markdown
## Description
Clear description of what changed and why

## Related Issues
Fixes #123

## Changes
- Change 1
- Change 2
- Change 3

## Testing
Steps to verify changes:
1. Step 1
2. Step 2

## Screenshots (if applicable)
[Add screenshots]

## Checklist
- [ ] Tests pass
- [ ] Docs updated
- [ ] No breaking changes
```

---

## 🐛 Bug Report Template

```markdown
## Description
Clear description of the bug

## Steps to Reproduce
1. Step 1
2. Step 2
3. Step 3

## Expected Behavior
What should happen

## Actual Behavior
What actually happens

## Environment
- OS: 
- Node.js: 
- Package version:

## Logs
[Paste relevant logs]

## Checklist
- [ ] Searched for existing issues
- [ ] Provided all required info
- [ ] Willing to help fix
```

---

## 🚀 Feature Request Template

```markdown
## Description
Clear description of the feature

## Problem
What problem does this solve?

## Proposed Solution
How should this work?

## Use Cases
Real-world use cases:
1. Use case 1
2. Use case 2

## Complexity
- [ ] Simple
- [ ] Medium
- [ ] Complex

## Checklist
- [ ] Searched for existing requests
- [ ] Clear problem statement
- [ ] Willing to implement
```

---

## 🔄 After Approval

### Getting Your PR Merged
1. All feedback addressed? ✅
2. CI/CD passing? ✅
3. At least one approval? ✅
4. Ready to merge!

### Post-Merge
- Your changes will be deployed in the next release
- You'll be credited as a contributor
- Your code is now part of CreatorOS! 🎉

---

## 📚 Resources

### Useful Docs
- [Authentication](./docs/AUTH.md)
- [Async Error Handling](./docs/ASYNC_ERROR_HANDLING.md)
- [Email Verification](./docs/EMAIL_VERIFICATION.md)
- [Nginx Load Balancing](./NGINX_LOAD_BALANCING.md)

### Learning Resources
- [GitHub Guides](https://guides.github.com/)
- [Node.js Documentation](https://nodejs.org/docs/)
- [Express.js Guide](https://expressjs.com/)
- [MongoDB Docs](https://docs.mongodb.com/)

### Community
- [Open an issue or ask a question](https://github.com/aashutoshkumarbhardwaj/CreatorOs/issues/new/choose)
- [Review recent work](https://github.com/aashutoshkumarbhardwaj/CreatorOs/pulls)

---

## 💡 Tips for Success

### For First-Time Contributors
- Start with "good first issues"
- Ask questions in comments
- Don't worry about being perfect
- We're here to help!

### For Regular Contributors
- Help review other PRs
- Mentor new contributors
- Suggest improvements
- Share knowledge

### Getting Help
Stuck? No problem!
- Comment on the issue
- Ask in discussions
- Reach out to maintainers
- Check existing docs

---

## 🙏 Thank You!

Every contribution matters, whether it's:
- 💻 Code
- 📝 Documentation
- 🐛 Bug reports
- 💡 Ideas
- ❓ Questions
- 🙌 Support

**Together, we're building something amazing for creators!**

---

## ❓ FAQs

**Q: Do I need permission to work on an issue?**  
A: Comment first so we know you're working on it. Helps avoid duplicates.

**Q: Can I make large changes?**  
A: For large features, open an issue first to discuss approach. Saves time!

**Q: What if my PR gets rejected?**  
A: It happens! We'll explain why. You can address feedback and try again.

**Q: How do I become a maintainer?**  
A: Consistent contributions, strong reviews, and active involvement. We'll reach out!

**Q: Can I work on multiple issues?**  
A: Yes! But communicate which issues you're taking.

---

**Happy Contributing! 🚀**
