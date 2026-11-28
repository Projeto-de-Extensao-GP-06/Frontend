import { createContext, useContext, useState, useEffect, useRef } from "react";
import { authService } from "../services/authService";
import { createChatSessionId, getStoredUser, getUserId, isCurrentChatUser, removeStoredChat, STORAGE_USER_KEY } from "../utils/chatStorage";

const AuthContext = createContext({});

/**
 * Seleciona apenas os campos mínimos necessários para UX antes de salvar no localStorage.
 * Permissões e dados sensíveis não devem ser persistidos localmente — a autorização
 * real deve sempre ser validada pelo backend.
 */
function pickStorageData(data) {
    if (!data) return {};
    const { id, nome, email, cargo, cargoNome, chatSessionId } = data;
    return { id, nome, email, cargo, cargoNome, chatSessionId };
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const authVersion = useRef(0);
    const userRef = useRef(user);
    userRef.current = user;

    // Efeito executado apenas uma vez quando a aplicação inicializa
    useEffect(() => {
        async function validarSessao() {
            const version = authVersion.current;
            const storedUser = localStorage.getItem(STORAGE_USER_KEY);

            // Se não há dados locais, não há sessão para validar
            if (!storedUser) {
                removeStoredChat();
                setLoading(false);
                return;
            }

            try {
                // Valida com o backend se o cookie de sessão ainda é válido
                // (se o access token estiver expirado, o interceptor renovará automaticamente via refresh-token)
                const userData = await authService.me();
                if (version !== authVersion.current) return;
                if (localStorage.getItem(STORAGE_USER_KEY) !== storedUser) {
                    removeStoredChat();
                    setUser(null);
                    return;
                }
                const previousUser = getStoredUser(storedUser);
                const sameUser = getUserId(previousUser) != null && getUserId(previousUser) === getUserId(userData);
                if (!sameUser || !previousUser?.chatSessionId) {
                    removeStoredChat();
                }
                const authenticatedUser = {
                    ...userData,
                    chatSessionId: sameUser && previousUser?.chatSessionId ? previousUser.chatSessionId : createChatSessionId(),
                };
                setUser(authenticatedUser);
                localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(pickStorageData(authenticatedUser)));
            } catch (err) {
                if (version !== authVersion.current) return;
                // Sessão expirada ou inválida no backend (refresh token também expirou/revogado) — limpa dados locais
                console.warn("Sessão inválida ou expirada:", err.message);
                setUser(null);
                if (localStorage.getItem(STORAGE_USER_KEY) === storedUser) {
                    localStorage.removeItem(STORAGE_USER_KEY);
                }
                removeStoredChat();
            } finally {
                if (version === authVersion.current) setLoading(false);
            }
        }

        const handleStorage = (event) => {
            if (event.storageArea !== localStorage || (event.key !== STORAGE_USER_KEY && event.key !== null)) return;
            const oldUser = getStoredUser(event.oldValue);
            const newUser = getStoredUser(event.newValue);
            if (event.key !== null && getUserId(oldUser) === getUserId(newUser) &&
                oldUser?.chatSessionId && oldUser.chatSessionId === newUser?.chatSessionId) return;

            authVersion.current += 1;
            removeStoredChat();
            if (!userRef.current) setLoading(false);
        };

        const handleFocus = () => {
            const currentUser = userRef.current;
            if (currentUser && !isCurrentChatUser(getUserId(currentUser), currentUser.chatSessionId)) {
                authVersion.current += 1;
                removeStoredChat();
            }
        };
        const handleVisibility = () => {
            if (document.visibilityState === "visible") handleFocus();
        };

        window.addEventListener("storage", handleStorage);
        window.addEventListener("focus", handleFocus);
        document.addEventListener("visibilitychange", handleVisibility);
        validarSessao();
        return () => {
            authVersion.current += 1;
            window.removeEventListener("storage", handleStorage);
            window.removeEventListener("focus", handleFocus);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, []);

    // Função de Login
    const login = async (email, senha) => {
        // Garante que nenhuma sessão em cache de outro usuário permaneça ao iniciar nova autenticação
        const version = ++authVersion.current;
        removeStoredChat();
        localStorage.removeItem(STORAGE_USER_KEY);
        setUser(null);

        const userData = await authService.login(email, senha);
        if (version !== authVersion.current || localStorage.getItem(STORAGE_USER_KEY)) {
            throw new Error("A sessão foi alterada em outra aba. Faça login novamente.");
        }

        // Atualiza estado e persiste apenas dados mínimos de UX no localStorage
        const authenticatedUser = { ...userData, chatSessionId: createChatSessionId() };
        setUser(authenticatedUser);
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(pickStorageData(authenticatedUser)));

        return authenticatedUser;
    };

    // Função de Logout
    const logout = async () => {
        const version = ++authVersion.current;
        removeStoredChat();
        localStorage.removeItem(STORAGE_USER_KEY);
        setUser(null);

        try {
            // Logout do Backend Java
            await authService.logout();
        } catch (err) {
            console.warn("Erro ao deslogar no backend:", err);
        }

        if (version !== authVersion.current || localStorage.getItem(STORAGE_USER_KEY)) return;
        try {
            // Logout do Agent Backend (revoga token e remove cookies)
            await authService.logoutAgent();
        } catch (err) {
            console.warn("Erro ao deslogar no Agent Backend:", err);
        }
    };

    // Atualiza dados locais do usuário (ex: após salvar perfil)
    const updateUser = (updatedUser) => {
        if (!isCurrentChatUser(getUserId(user), user?.chatSessionId)) return;
        setUser((currentUser) => {
            if (!currentUser || currentUser.chatSessionId !== user.chatSessionId ||
                !isCurrentChatUser(getUserId(user), user.chatSessionId)) return currentUser;
            const nextUser = { ...currentUser, ...updatedUser };
            localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(pickStorageData(nextUser)));
            return nextUser;
        });
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                isAuthenticated: !!user,
                loading,
                login,
                logout,
                updateUser,
                refreshToken: authService.refreshToken,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// Hook customizado para facilitar o uso nos componentes
export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error("useAuth deve ser utilizado dentro de um AuthProvider");
    }

    return context;
}
