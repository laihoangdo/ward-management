import './footer.scss';

import React from 'react';
import { Col, Row } from 'react-bootstrap';

const Footer = () => (
  <div className="footer page-content">
    <Row>
      <Col md="12">
        <p className="mb-0 small text-body-secondary">Hệ thống quản lý địa bàn và dân cư · Sử dụng nội bộ</p>
      </Col>
    </Row>
  </div>
);

export default Footer;
