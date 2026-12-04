import './home.scss';

import React, { useEffect } from 'react';
import { Alert, Col, Row } from 'react-bootstrap';
import { useLocation, useNavigate } from 'react-router';

import { useAppSelector } from 'app/config/store';
import { REDIRECT_URL, getLoginUrl, safeRedirectPath } from 'app/shared/util/url-utils';

export const Home = () => {
  const account = useAppSelector(state => state.authentication.account);
  const pageLocation = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const stored = localStorage.getItem(REDIRECT_URL);
    if (stored !== null) {
      localStorage.removeItem(REDIRECT_URL);
      // A value saved by an older build (e.g. "/sunnytech.cloud/sign-in") must not strand the user on a refused URL.
      location.href = `${location.origin}${safeRedirectPath(stored) ?? '/dashboard'}`;
    }
  });

  return (
    <Row className="home-portal">
      <Col lg="10" className="mx-auto">
        <div className="home-portal-shell p-3 p-md-4 rounded-3">
          <h1 className="h2 home-portal-title mb-3">Quản lý địa bàn và dân cư</h1>
          <div className="home-hero p-4 mb-4 rounded-3 text-white">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
              <div>
                <p className="home-hero-subtitle small mb-2">Hệ thống an ninh địa bàn</p>
                <h2 className="h3 fw-bold mb-1 text-white">Không gian làm việc địa bàn</h2>
                <p className="home-hero-desc mb-0">
                  Tra cứu hộ dân, nhân khẩu và hồ sơ; xem vị trí trên bản đồ và ghi nhận kiểm tra trong phạm vi được phân công.
                </p>
              </div>
              <button
                type="button"
                className="btn home-hero-cta fw-bold px-4 py-2 text-nowrap"
                style={{ minHeight: '44px' }}
                onClick={() => navigate('/dashboard')}
              >
                Mở không gian làm việc
              </button>
            </div>
          </div>

          {account?.login ? (
            <div>
              <Alert variant="success" className="home-status-alert mb-0">
                Bạn đang đăng nhập bằng tài khoản &quot;{account.login}&quot;.
              </Alert>
            </div>
          ) : (
            <div>
              <Alert variant="warning" className="home-status-alert mb-0">
                Đăng nhập bằng tài khoản được cấp để truy cập dữ liệu địa bàn.
                <button
                  type="button"
                  className="btn home-login-btn d-block mt-3"
                  style={{ minHeight: '44px' }}
                  onClick={() =>
                    navigate(getLoginUrl(), {
                      state: { from: pageLocation },
                    })
                  }
                >
                  Đăng nhập
                </button>
              </Alert>
            </div>
          )}
        </div>
      </Col>
    </Row>
  );
};

export default Home;
