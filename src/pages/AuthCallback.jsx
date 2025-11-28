import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'

const AuthCallback = () => {
  const navigate = useNavigate()
  const [error, setError] = useState(null)

  useEffect(() => {
    const handleCallback = async () => {
      try {
        // Handle Microsoft Entra redirect response
        const response = await authService.handleRedirectResponse()
        
        if (response && response.success) {
          navigate('/chat')
        } else {
          // Check if already authenticated
          if (authService.isAuthenticated()) {
            navigate('/chat')
          } else {
            setError('Authentication failed. Please try again.')
            setTimeout(() => navigate('/'), 3000)
          }
        }
      } catch (err) {
        console.error('Auth error:', err)
        setError('Failed to complete authentication. Please try again.')
        setTimeout(() => navigate('/'), 3000)
      }
    }

    handleCallback()
  }, [navigate])

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        {error ? (
          <>
            <i className="fas fa-exclamation-circle" style={styles.errorIcon}></i>
            <h2 style={styles.errorTitle}>Authentication Error</h2>
            <p style={styles.errorMessage}>{error}</p>
            <p style={styles.redirect}>Redirecting to login...</p>
          </>
        ) : (
          <>
            <i className="fas fa-spinner fa-spin" style={styles.spinner}></i>
            <h2 style={styles.title}>Authenticating...</h2>
            <p style={styles.message}>Please wait while we complete your login</p>
          </>
        )}
      </div>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
  },
  content: {
    background: 'white',
    padding: '40px',
    borderRadius: '20px',
    textAlign: 'center',
    maxWidth: '400px',
    boxShadow: '0 20px 40px rgba(0, 0, 0, 0.1)',
  },
  spinner: {
    fontSize: '48px',
    color: '#642192',
    marginBottom: '20px',
  },
  errorIcon: {
    fontSize: '48px',
    color: '#e74c3c',
    marginBottom: '20px',
  },
  title: {
    fontSize: '24px',
    color: '#2c3e50',
    marginBottom: '10px',
  },
  errorTitle: {
    fontSize: '24px',
    color: '#e74c3c',
    marginBottom: '10px',
  },
  message: {
    fontSize: '16px',
    color: '#666',
  },
  errorMessage: {
    fontSize: '16px',
    color: '#666',
    marginBottom: '10px',
  },
  redirect: {
    fontSize: '14px',
    color: '#999',
    fontStyle: 'italic',
  },
}

export default AuthCallback
