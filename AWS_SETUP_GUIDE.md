# AWS Account Setup Guide — FinTrack

1. Go to [https://aws.amazon.com/](https://aws.amazon.com/) and create your AWS account.
2. Complete email verification, identity/phone verification, and billing setup.
3. **Immediately enable MFA** on the root account (IAM → Security credentials → Assign MFA device).
4. **Do NOT use root credentials for deployments.** Create an IAM user or IAM Identity Center (SSO) admin user with least-privilege permissions for ECR, ECS Express Mode, Amplify, Secrets Manager, and S3.
5. Set an **AWS Budget Alert** (e.g., \$10/month and \$25/month) in Billing → Budgets to avoid unexpected charges.
6. Confirm region selection (recommended: `ap-south-1` Mumbai for lowest latency in India, or `us-east-1`).
