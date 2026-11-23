import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

const createToken = (
	payload: JwtPayload,
	secret: string,
	expiresIn: SignOptions["expiresIn"],
) => jwt.sign(payload, secret, { expiresIn, algorithm: "HS256" });

function verifyToken(token: string, secret: string) {
	try {
		return jwt.verify(token, secret, { algorithms: ["HS256"] });
	} catch {
		return null;
	}
}

export const jwtUtils = { createToken, verifyToken };
