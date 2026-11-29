export default function Loading() {
  return (
    <main className="page-wrapper">
      <div className="container" style={{ paddingTop: 'var(--space-8)' }}>
        
        {/* Skeleton Header */}
        <div style={{ maxWidth: '680px', marginBottom: 'var(--space-8)' }}>
          <div
            style={{
              width: '120px',
              height: '18px',
              backgroundColor: 'var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: 'var(--space-3)',
              animation: 'pulse 1.8s infinite ease-in-out'
            }}
          />
          <div
            style={{
              width: '75%',
              height: '36px',
              backgroundColor: 'var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: 'var(--space-3)',
              animation: 'pulse 1.8s infinite ease-in-out'
            }}
          />
          <div
            style={{
              width: '90%',
              height: '18px',
              backgroundColor: 'var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              animation: 'pulse 1.8s infinite ease-in-out'
            }}
          />
        </div>

        {/* Skeleton Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 'var(--space-6)' }}>
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="card"
              style={{
                padding: 'var(--space-6)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
                minHeight: '220px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div style={{ width: '70px', height: '16px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', animation: 'pulse 1.8s infinite ease-in-out' }} />
                <div style={{ width: '50px', height: '16px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', animation: 'pulse 1.8s infinite ease-in-out' }} />
              </div>
              <div style={{ width: '85%', height: '24px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', marginTop: 'var(--space-2)', animation: 'pulse 1.8s infinite ease-in-out' }} />
              <div style={{ width: '100%', height: '14px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', animation: 'pulse 1.8s infinite ease-in-out' }} />
              <div style={{ width: '60%', height: '14px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', animation: 'pulse 1.8s infinite ease-in-out' }} />
              <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: 'var(--space-3)' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '999px', backgroundColor: 'var(--border-subtle)', animation: 'pulse 1.8s infinite ease-in-out' }} />
                <div style={{ width: '100px', height: '14px', backgroundColor: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', animation: 'pulse 1.8s infinite ease-in-out' }} />
              </div>
            </div>
          ))}
        </div>

      </div>
    </main>
  );
}
