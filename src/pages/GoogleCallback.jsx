import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const GoogleCallback = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const processedRef = React.useRef(false);
    const { setAuthFromGoogle } = useAuth();

    useEffect(() => {
        if (processedRef.current) return;

        const token = searchParams.get('token');
        const userParam = searchParams.get('user');
        const error = searchParams.get('error');

        if (error) {
            console.error('[Google OAuth] Error:', error);
            processedRef.current = true;
            navigate('/login?error=' + error);
            return;
        }

        if (token && userParam) {
            try {
                const user = JSON.parse(decodeURIComponent(userParam));
                processedRef.current = true;
                setAuthFromGoogle(token, user);
                navigate('/dashboard');
            } catch (e) {
                console.error('[Google OAuth] Parse error:', e);
                processedRef.current = true;
                navigate('/login?error=parse_failed');
            }
        } else {
            // Only redirect if we definitely don't have params
            // But sometimes params take a tick to populate in some routers? 
            // Standard useSearchParams should be immediate though.
            if (!token && !userParam && !error) {
                // Wait a bit or assume error? 
                // Actually this else branch executes if params are missing.
                processedRef.current = true;
                navigate('/login?error=missing_data');
            }
        }
    }, [searchParams, navigate, setAuthFromGoogle]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
            <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                <p className="mt-4 text-gray-600">Completing sign in...</p>
            </div>
        </div>
    );
};

export default GoogleCallback;
