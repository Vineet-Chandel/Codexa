const { verifySessionToken } = require("../../middlewares/userAuth");

const authenticateSocket = async (token) => {
    try {
        if (!token) {
            return null;
        }
        const { user } = await verifySessionToken(token);
        return user;
    } catch {
        return null;
    }
};

module.exports = {
    authenticateSocket,
};
