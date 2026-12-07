INSERT INTO companies (id, data) VALUES
('c001', '{"id":"c001","name":"深开鸿","short":"深","industry":"操作系统 / 智能终端","scale":"500-1000人","city":"深圳","desc":"聚焦 OpenHarmony 发行版与行业解决方案，推动开源鸿蒙在千行百业的落地。","source":"企业官网"}'::jsonb),
('c002', '{"id":"c002","name":"润和软件","short":"润","industry":"软件服务 / 芯片适配","scale":"10000人以上","city":"南京","desc":"国内领先的 OpenHarmony 生态服务商，提供芯片移植、模组与行业发行版方案。","source":"公开年报"}'::jsonb),
('c003', '{"id":"c003","name":"华为终端","short":"华","industry":"智能终端 / 生态","scale":"10000人以上","city":"深圳","desc":"HarmonyOS 生态的核心推动者，持续建设原生应用与全场景智慧体验。","source":"企业官网"}'::jsonb),
('c004', '{"id":"c004","name":"开放原子开源基金会","short":"原","industry":"开源基金会","scale":"公益组织","city":"北京","desc":"OpenHarmony 等开源项目的托管机构，致力于建设健康的开源软件生态。","source":"基金会官网"}'::jsonb),
('c005', '{"id":"c005","name":"软通动力","short":"软","industry":"软件与信息技术服务","scale":"10000人以上","city":"北京","desc":"提供端到端的数字化解决方案，在鸿蒙应用开发与测试领域有深厚积累。","source":"公开年报"}'::jsonb),
('c006', '{"id":"c006","name":"九联开鸿","short":"九","industry":"智能物联 / OTT","scale":"1000-5000人","city":"惠州","desc":"专注智能终端与物联网设备，基于 OpenHarmony 打造全场景互联产品。","source":"企业官网"}'::jsonb),
('c007', '{"id":"c007","name":"中软国际","short":"中","industry":"软件服务","scale":"10000人以上","city":"北京","desc":"大型软件与信息技术服务企业，为鸿蒙生态提供规模化开发与交付能力。","source":"公开年报"}'::jsonb),
('c008', '{"id":"c008","name":"诚迈科技","short":"诚","industry":"操作系统 / 智能终端","scale":"5000-10000人","city":"南京","desc":"长期参与操作系统与芯片适配研发，是开源鸿蒙生态的重要参与者。","source":"企业官网"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
