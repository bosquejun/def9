# Select the fourth official module

Type: grilling
Status: closed

## Question

Should email and self-service account recovery be release gates, or should the preview focus on installing feedback with operator-assisted recovery?

## Answer

Decided 2026-12-22: ship the preview without email. Email and self-service account recovery are not release gates. An admin resets passwords by creating a token and handing it over, and invitations are links an admin shares. The email module and features that depend on it wait until a provider is chosen.
