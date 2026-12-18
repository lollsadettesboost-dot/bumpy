# Installazione

1. Genera TOKEN_KEY e conservala: senza, i token salvati sono illeggibili.
2. Compila .env (PUBLIC_URL, bot, Stripe, indirizzi crypto).
3. docker compose up -d --build
4. Apri /login, crea il primo account, poi REGISTRATION_OPEN=0.
5. Accounts → incolla un token. Servers → invito, bot, Set up.